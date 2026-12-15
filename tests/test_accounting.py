from pathlib import Path
import subprocess
import tempfile
import unittest
import json

ROOT = Path(__file__).resolve().parents[1]
FILES = ROOT / 'files'


class Accounting(unittest.TestCase):
    def test_flow_deltas(self):
        with tempfile.TemporaryDirectory() as name:
            base = Path(name)
            prev = base / 'prev'
            snap = base / 'next'
            prev.write_text('tcp:192.168.88.5:101:8.8.8.8:443\t100\t200\n')
            def run(tx, rx, src='192.168.88.5', ready=1):
                line = f'ipv4 2 tcp 6 99 ESTABLISHED src={src} dst=8.8.8.8 sport=101 dport=443 bytes={tx} src=8.8.8.8 dst={src} bytes={rx}\n'
                cmd = ['awk', '-v', f'ready={ready}', '-v', f'prev={prev}', '-v', f'snap={snap}', '-v', f'dir={base}', '-v', 'rx=300', '-v', 'tx=100', '-f', str(FILES/'usr/lib/n5000/flows.awk')]
                return subprocess.run(cmd, input=line, text=True, capture_output=True, check=True).stdout.strip()
            self.assertEqual(run(150,420).split()[-1], '270')
            self.assertEqual(run(80,150), '')
            self.assertEqual(run(4294967596,8589934892), '')
            self.assertEqual(run(50,70,'192.168.89.2').split()[-1], '120')
            self.assertEqual(run(50,70,'10.2.0.1'), '')
            self.assertEqual(run(150,420,ready=0), '')

    def test_month_boundary(self):
        with tempfile.TemporaryDirectory() as name:
            base = Path(name)
            history = base/'history'
            history.mkdir()
            def record(month,n):
                return json.dumps(dict(month=month,rx=n,tx=1,days={month+'-01':dict(rx=n,tx=1)}))
            (history/'2026-12.json').write_text(record('2026-12',50))
            (history/'2027-01.json').write_text(record('2027-01',100))
            (base/'active').write_text(record('2026-12',80))
            script=(FILES/'www/cgi-bin/traffic').read_text().split('case "$ACTION" in')[0]
            script=script.replace('. /usr/lib/n5000/api.sh','').replace('/etc/traffic',str(history)).replace('/tmp/trafficd/month.json',str(base/'active'))
            script=script.replace('$(date +%F)','2027-01-01').replace('$(date +%Y-%m)','2027-01')
            summary=json.loads(subprocess.check_output(['sh','-c',script+'\ngen_summary'],text=True))
            self.assertEqual(summary['today']['total'],101)
            self.assertEqual(summary['month']['total'],101)
            self.assertEqual([r['total'] for r in summary['days']],[51,101])

    def test_mono_and_menus(self):
        self.assertNotIn('on_primary', (FILES/'usr/share/ucode/luci/template/themes/mono/head.ut').read_text())
        self.assertFalse((FILES/'usr/share/luci/menu.d/n5000-rust.json').exists())
        self.assertIn("option speedtest '0'",(FILES/'etc/config/n5000').read_text())
