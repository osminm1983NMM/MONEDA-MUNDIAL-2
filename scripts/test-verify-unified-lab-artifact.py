import hashlib, importlib.util, json, tempfile, unittest, zipfile
from pathlib import Path
s=importlib.util.spec_from_file_location('verify',Path(__file__).with_name('verify-unified-lab-artifact.py')); v=importlib.util.module_from_spec(s);s.loader.exec_module(v)
R='a'*40; L='b'*64; APK=b'synthetic APK bytes'; H=hashlib.sha256(APK).hexdigest()
BASE={v.APK:APK,'SHA256SUMS':H+'  '+v.APK+'\n','revision.txt':R+'\n','emulator-validation.txt':f'revision={R}\nrun_id=123\nrun_attempt=1\nandroid_api=35\nsmoke=passed\n','dependency-lock.sha256':L+'  package-lock.json\n','npm-audit.json':json.dumps({'metadata':{'vulnerabilities':{'total':0}},'vulnerabilities':{}}),'unified-badging.txt':"package: name='com.monedamundial.unifiedlab'\nnative-code: 'arm64-v8a' 'x86_64'\n",'unified-signature.txt':'Verified using v2 scheme (APK Signature Scheme v2): true\n','unified-manifest.txt':'    A: android:allowBackup(0x01010280)=(type 0x12)0x0\n','unified-permissions.txt':'android.permission.INTERNET\n'}
class Cases(unittest.TestCase):
 def verify(self, patch=None, remove=None, wrong_zip=False):
  with tempfile.TemporaryDirectory() as d:
   p=Path(d)/'file.zip'; data={**BASE,**(patch or {})}
   if remove: del data[remove]
   with zipfile.ZipFile(p,'w') as z:
    for k,val in data.items():z.writestr(k,val)
   return v.verify(p,zip_sha='c'*64 if wrong_zip else hashlib.sha256(p.read_bytes()).hexdigest(),revision=R,run_id='123',attempt='1',lock_sha=L)
 def test_valid(self): self.assertEqual(self.verify()['apk_sha256'],H)
 def test_zip(self):
  with self.assertRaisesRegex(ValueError,'archive digest'): self.verify(wrong_zip=True)
 def test_rejections(self):
  for patch in [{v.APK:b'altered'},{'revision.txt':'d'*40+'\n'},{'emulator-validation.txt':BASE['emulator-validation.txt'].replace('passed','failed')},{'dependency-lock.sha256':'c'*64+'  package-lock.json\n'},{'npm-audit.json':'{}'},{'unified-badging.txt':'invalid'},{'unified-signature.txt':'invalid'},{'unified-permissions.txt':'android.permission.INTERNET\nandroid.permission.READ_EXTERNAL_STORAGE'},{'unified-manifest.txt':BASE['unified-manifest.txt'].replace('0x0\n','0x1\n')},{'../escape':'no'}]:
   with self.subTest(patch=list(patch)), self.assertRaises(ValueError): self.verify(patch)
 def test_missing(self):
  with self.assertRaisesRegex(ValueError,'members'):self.verify(remove='revision.txt')
 def test_ambiguous_evidence(self):
  for patch in [
   {'unified-badging.txt':BASE['unified-badging.txt']+"package: name='wrong.package'\n"},
   {'unified-badging.txt':"comment: package: name='com.monedamundial.unifiedlab'\nnative-code: 'arm64-v8a' 'x86_64'\n"},
   {'unified-signature.txt':BASE['unified-signature.txt']+'Verified using v2 scheme (APK Signature Scheme v2): false\n'},
   {'unified-permissions.txt':'android.permission.INTERNET_OTHER\n'},
   {'unified-manifest.txt':BASE['unified-manifest.txt']+'    A: android:debuggable="true"\n'},
   {'unified-manifest.txt':BASE['unified-manifest.txt']+'    A: android:debuggable(0x0101000f)=(type 0x12)0x0\n    A: android:debuggable(0x0101000f)=(type 0x12)0x0\n'},
   {'unified-manifest.txt':BASE['unified-manifest.txt']+'    A: android:allowBackup="true"\n'},
  ]:
   with self.subTest(patch=patch), self.assertRaises(ValueError): self.verify(patch)
if __name__=='__main__':unittest.main()
