"""Build the page the browser suite tests, from the frozen catalogue in
tests/fixtures/catalog/ and the current code (ADR-069). Data updates therefore
cannot break the suite; only code, template or asset changes can.

Usage: python tests/build_fixture_page.py <output directory>
"""

import os
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
FIXTURE = ROOT / "tests" / "fixtures" / "catalog"


def main() -> int:
    if len(sys.argv) != 2:
        print(__doc__)
        return 2
    # Read by scripts/validate.py at import time, so set it before importing.
    os.environ["VENUE_RADAR_DATA"] = str(FIXTURE)
    sys.path.insert(0, str(ROOT / "scripts"))
    from build_site import build_site

    print(build_site(docs_dir=Path(sys.argv[1]).resolve()))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
