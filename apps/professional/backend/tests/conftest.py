import os, pathlib, sys, tempfile
ROOT = pathlib.Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
_tmp = tempfile.mkdtemp()
os.environ.update(APP_ENV='test', DATABASE_URL=os.environ.get('TEST_DATABASE_URL') or f'sqlite:///{_tmp}/test.db', SECRET_KEY='test-secret', ALLOW_DEV_LOGIN='true',
                  BOOTSTRAP_ADMIN_EMAIL='admin@x.com', GOOGLE_CLIENT_ID='')
