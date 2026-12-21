"""Build the single-owner trial from source and a fixed list of synthetic fixtures."""
from pathlib import Path
from zipfile import ZIP_DEFLATED, ZipFile

from owner_preview import ROOT, generate


def build(destination: Path):
    fixtures = ROOT / 'shared/fixtures'
    with ZipFile(destination, 'w', compression=ZIP_DEFLATED) as package:
        package.writestr('Code.gs', generate().encode('utf-8'))
        package.write(ROOT / 'docs/deploy/CLIENT_TRIAL.txt', 'START-HERE.txt')
        for name, source in [('sample-transactions.csv', 'trial_transactions.csv'),
                             ('transactions-template.csv', 'transactions_template.csv')]:
            csv = (fixtures / source).read_text(encoding='utf-8-sig').replace('\n', '\r\n')
            package.writestr(name, csv.encode('utf-8-sig'))


if __name__ == '__main__':
    build(ROOT / 'HOP-Google-Client-Trial.zip')
