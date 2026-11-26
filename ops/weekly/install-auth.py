"""Install the weekly proxy's private upstream credential for the nginx master."""
import base64
import os
from pathlib import Path
import shlex
import shutil
import tempfile

settings = {}
for line in Path('/etc/weekly-report.env').read_text().splitlines():
    if line.strip() and not line.lstrip().startswith('#'):
        key, value = line.split('=', 1)
        settings[key] = shlex.split(value)[0] if value else ''
password = (base64.b64decode(settings['WEEKLY_PASSWORD_BASE64'], validate=True)
            if settings.get('WEEKLY_PASSWORD_BASE64') else settings['WEEKLY_PASSWORD'].encode())
encoded = base64.b64encode(settings['WEEKLY_USER'].encode() + b':' + password).decode()
directory = Path('/etc/nginx/snippets')
with tempfile.NamedTemporaryFile(mode='w', dir=directory, delete=False) as temp:
    temp.write(f'proxy_set_header Authorization "Basic {encoded}";\n')
os.replace(temp.name, directory / 'trpg-weekly-upstream.inc')
shutil.copyfile(Path(__file__).with_name('nginx.conf'), directory / 'weekly-report.conf')
