"""Offline regression tests. All mutations are redirected to a temporary fake router."""
import json, os, re, subprocess, tempfile, unittest
from pathlib import Path
ROOT = Path(__file__).resolve().parents[1]

class Router(unittest.TestCase):
 def setUp(self):
  self.tmp=tempfile.TemporaryDirectory();self.base=Path(self.tmp.name)
  for d in ['etc/config','tmp','root','sys','proc','bin','usr/sbin','www']:(self.base/d).mkdir(parents=True,exist_ok=True)
  self.env=dict(os.environ,PATH=str(self.base/'bin')+':'+os.environ['PATH'],REQUEST_METHOD='POST',CONTENT_LENGTH='0',QUERY_STRING='',SCRIPT_NAME='/cgi-bin/ops',HTTP_X_N5000_SESSION='a'*32)
  self.mock('ubus', 'echo \'{"values":{"username":"root","token":"ok"}}\'')
  self.mock('uci','printf \'%s\\n\' "$*" >> "'+str(self.base/'uci.log')+'"\ncase "$*" in *add*) echo cfg123456 ;; esac')
  self.mock('wifi', ':')
 def tearDown(self):self.tmp.cleanup()
 def mock(self,name,code):
  p=self.base/'bin'/name;p.write_text('#!/bin/sh\n'+code+'\n');p.chmod(0o755)
 def source(self,rel):
  s=(ROOT/rel).read_text()
  s=s.replace('PATH=/usr/sbin:/usr/bin:/sbin:/bin','PATH='+self.env['PATH'])
  s=s.replace('. /usr/lib/n5000/api.sh','') # Gate separately exercised below.
  s=re.sub(r'/usr/sbin/|/etc/|/tmp/|/root/|/sys/',lambda m:str(self.base)+m.group(),s)
  # Restore executable PATH after filesystem redirects.
  s=re.sub(r'^PATH=.*$', 'PATH='+self.env['PATH'],s,flags=re.M)
  return s
 def runscript(self,rel,body=None,query='',args=(),extra=None,gate=False):
  s=self.source(rel)
  if gate:s=(ROOT/rel).read_text()+'\necho ALLOWED\n'
  env=dict(self.env,QUERY_STRING=query)
  if extra:env.update(extra)
  data=json.dumps(body) if body is not None else ''
  if body is not None:env['CONTENT_LENGTH']=str(len(data.encode()))
  p=self.base/'run.sh';p.write_text(s)
  return subprocess.run(['sh',str(p),*args],input=data,text=True,env=env,capture_output=True,timeout=10)
 def log(self):return (self.base/'uci.log').read_text() if (self.base/'uci.log').exists() else ''
 def test_gate_auth_and_methods(self):
  cases=[({},True),({'HTTP_X_N5000_SESSION':''},False),({'HTTP_X_N5000_SESSION':'z'*32},False),({'HTTP_X_N5000_SESSION':'a'*31},False),({'REQUEST_METHOD':'DELETE'},False),({'CONTENT_LENGTH':'-1'},False),({'CONTENT_LENGTH':'9999999'},False),({'REQUEST_METHOD':'GET','QUERY_STRING':'action=guest'},False),({'REQUEST_METHOD':'GET','QUERY_STRING':'action=status'},True)]
  for env,allowed in cases:
   with self.subTest(env=env):
    out=self.runscript('files/usr/lib/n5000/api.sh',extra=env,gate=True).stdout
    self.assertEqual('ALLOWED' in out,allowed,out)
 def test_gate_rejects_non_admin_and_partial_login(self):
  for values in [{'username':'guest','token':'t'},{'username':'root'},{'username':'root','token':'t','pending_auth_plugins':['totp']}]:
   self.mock('ubus',"echo '"+json.dumps({'values':values})+"'")
   self.assertNotIn('ALLOWED',self.runscript('files/usr/lib/n5000/api.sh',gate=True).stdout)
 def test_gate_body_validation(self):
  result=self.runscript('files/usr/lib/n5000/api.sh',body=['bad'],gate=True)
  self.assertIn('400 Bad Request',result.stdout)
 def test_guest_false_is_preserved(self):
  self.runscript('files/www/cgi-bin/ops',{'enabled':False},'action=guest')
  self.assertIn('wireless.guest_radio0.disabled=1',self.log())
  self.assertIn('wireless.guest_radio1.disabled=1',self.log())
 def test_guest_true_is_preserved(self):
  self.runscript('files/www/cgi-bin/ops',{'enabled':True},'action=guest')
  self.assertIn('wireless.guest_radio0.disabled=0',self.log())
 def test_guest_long_password_rejected(self):
  out=self.runscript('files/www/cgi-bin/ops',{'key':'x'*64},'action=guest')
  self.assertIn('最长',out.stdout);self.assertNotIn('set',self.log())
 def test_favorites_selector_injection(self):
  out=self.runscript('files/www/cgi-bin/favorites',{'id':'@site[0]'},'action=del_site')
  self.assertIn('无效 ID',out.stdout);self.assertEqual(self.log(),'')
 def test_favorites_create_unique_section(self):
  out=self.runscript('files/www/cgi-bin/favorites',{'name':'x','url':'https://example.org'},'action=save_site')
  self.assertIn('add favorites site',self.log());self.assertIn('cfg123456',out.stdout)
 def test_invalid_appfilter_does_not_delete_rules(self):
  for body in [{},{'global':{},'devices':[{'mac':'evil;'}]},{'global':{},'devices':'bad'}]:
   out=self.runscript('files/www/cgi-bin/appfilter',body,'action=save')
   self.assertIn('无效规则',out.stdout);self.assertEqual(self.log(),'')
 def test_game_port_range(self):
  for port in ['0','65536','9999999999999999999999999999']:
   out=self.runscript('files/www/cgi-bin/gameaccel',{'ext':port,'int':'80','ip':'192.168.88.2'},'action=port_add')
   self.assertIn('1-65535',out.stdout);self.assertEqual(self.log(),'')
 def test_game_invalid_ip(self):
  out=self.runscript('files/www/cgi-bin/gameaccel',{'ip':'192.168.999.1'},'action=dev_add')
  self.assertIn('有效',out.stdout);self.assertEqual(self.log(),'')
 def test_game_combined_protocol(self):
  self.runscript('files/www/cgi-bin/gameaccel',{'ext':'1234','int':'1234','ip':'192.168.88.2','proto':'tcpudp'},'action=port_add')
  self.assertIn('proto=tcp udp',self.log());self.assertIn('dest=lan',self.log());self.assertNotIn("enabled='1'",self.log())
 def test_lowlatency_zero_upload(self):
  out=self.runscript('files/www/cgi-bin/gameaccel',{'mode':'lowlatency','download':10000,'upload':0},'action=mode')
  self.assertIn('带宽',out.stdout);self.assertNotIn('set',self.log())
 def test_appfilter_first_boot_valid_json(self):
  (self.base/'tmp/dhcp.leases').write_text('0 aa:bb:cc:dd:ee:ff 192.168.88.2 test *\n')
  out=self.runscript('files/usr/sbin/appfilter',args=['state'])
  obj=json.loads(out.stdout);self.assertEqual(obj['devices'],[]);self.assertEqual(obj['leases'][0]['mac'],'aa:bb:cc:dd:ee:ff')
 def test_status_quoted_ssid(self):
  self.mock('iwinfo', "printf 'wlan0 ESSID: \"test\\\\ssid\"\\n'")
  self.mock('ip',':');self.mock('iw',':')
  out=self.runscript('files/www/cgi-bin/rstatus')
  obj=json.loads(out.stdout.split('\n\n',1)[1]);self.assertEqual(obj['ssid'],'test\\ssid')
 def test_backup_roundtrip_and_corruption(self):
  (self.base/'etc/openwrt_release').write_text('test\n');(self.base/'etc/config/network').write_text('config test\n')
  out=self.runscript('files/usr/sbin/n5000-backup',args=['backup']);self.assertEqual(out.returncode,0,out.stderr)
  out=self.runscript('files/usr/sbin/n5000-backup',args=['verify']);self.assertEqual(out.returncode,0,out.stderr)
  archive=next((self.base/'root/backups').glob('*.enc'));archive.write_bytes(b'broken')
  out=self.runscript('files/usr/sbin/n5000-backup',args=['verify']);self.assertNotEqual(out.returncode,0)
 def test_backup_missing_required_config_fails(self):
  (self.base/'etc/config').rmdir()
  out=self.runscript('files/usr/sbin/n5000-backup',args=['backup']);self.assertNotEqual(out.returncode,0)
  self.assertEqual(list((self.base/'root/backups').glob('*.enc')),[])
 def test_traffic_continues_without_appfilter(self):
  stat=self.base/'sys/class/net/eth1/statistics';stat.mkdir(parents=True)
  for name in ['rx_bytes','tx_bytes']:(stat/name).write_text('100\n')
  self.mock('sleep',f'''n=$(cat '{self.base}/cycle' 2>/dev/null); n=$((${{n:-0}}+1)); echo "$n" > '{self.base}/cycle'
echo $((100 + n * 100)) > '{stat}/rx_bytes'
[ "$n" -lt 3 ] || kill -TERM "$PPID"
''')
  out=self.runscript('files/usr/sbin/trafficd');self.assertEqual(out.returncode,0,out.stderr)
  obj=json.loads((self.base/'tmp/trafficd/month.json').read_text());self.assertEqual(obj['rx'],200)
 def test_traffic_invalid_interval(self):
  out=self.runscript('files/usr/sbin/trafficd',extra={'FLUSH_EVERY':'0'});self.assertNotEqual(out.returncode,0)

class Repository(unittest.TestCase):
 def test_syntax(self):
  counts={}
  for p in ROOT.rglob('*'):
   if not p.is_file() or '__pycache__' in p.parts:continue
   if p.suffix=='.json':json.loads(p.read_text());counts['json']=counts.get('json',0)+1
   command=None
   if p.read_bytes().lstrip().startswith(b'#!/bin/sh'):command=['sh','-n',str(p)];kind='shell'
   elif p.suffix=='.js':command=['node','--check',str(p)];kind='js'
   elif p.suffix=='.py':compile(p.read_text(),str(p),'exec')
   if command:
    result=subprocess.run(command,capture_output=True,text=True);self.assertEqual(result.returncode,0,str(p)+result.stderr);counts[kind]=counts.get(kind,0)+1
  print('Syntax checks:',counts)
 def test_cgi_gate_coverage(self):
  for p in (ROOT/'files/www/cgi-bin').iterdir():
   if p.name!='menuver':self.assertIn('. /usr/lib/n5000/api.sh',p.read_text())
 def test_no_empty_menu_override(self):self.assertFalse((ROOT/'files/www/luci-static/resources/menu-argon.js').exists())
 def test_workflow_paths(self):
  for p in (ROOT/'.github/workflows').glob('*.yml'):
   self.assertNotIn('n5000-custom/',p.read_text());self.assertNotIn('cgi-bin/vault',p.read_text())

if __name__=='__main__':unittest.main(verbosity=2)
