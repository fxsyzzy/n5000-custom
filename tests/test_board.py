import importlib.util,sys,tempfile,unittest
from pathlib import Path
ROOT=Path(__file__).resolve().parents[1]
sys.path.insert(0,str(ROOT/'board'))
from platform_upgrade import patch_platform_upgrade
from apply import copy_board_files

class BoardTests(unittest.TestCase):
 def test_platform_patch_is_idempotent(self):
  source='''platform_do_upgrade() {
\tcase "$board" in
\tnradio,c8-668gl)
\t\temmc_do_upgrade "$1"
\t\t;;
\tesac
}
platform_check_image() {
\tcase "$board" in
\tnradio,c8-668gl)
\t\treturn 0
\t\t;;
\tesac
}
platform_copy_config() {
\tcase "$board" in
\tnradio,c8-668gl|\\
\tother,board)
\t\temmc_copy_config
\t\t;;
\tesac
}
'''
  patched=patch_platform_upgrade(source)
  self.assertEqual(patch_platform_upgrade(patched),patched)
  self.assertEqual(patched.count('nradio,n5000'),3)
  self.assertIn('[ -b /dev/mmcblk0p4 ] || return 1',patched)
  self.assertIn('other,board',patched)
 def test_missing_upstream_anchor_fails(self):
  with self.assertRaises(ValueError):patch_platform_upgrade('platform_do_upgrade() {\n}\n')
 def test_board_script_permissions(self):
  with tempfile.TemporaryDirectory() as d:
   copy_board_files(ROOT/'board/files',Path(d))
   for rel in ['etc/board.d/06-nradio-n5000-wifi','etc/hotplug.d/ieee80211/15-nradio-n5000-wifi-mac','lib/preinit/35_nradio_tf_overlay']:
    self.assertEqual((Path(d)/rel).stat().st_mode & 0o777,0o755)
