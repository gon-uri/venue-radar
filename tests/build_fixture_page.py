"""Build the page the browser suite tests, from the frozen catalogue in
tests/fixtures/catalog/ and the current code (ADR-069). Data updates therefore
cannot break the suite; only code, template or asset changes can.

Usage: python tests/build_fixture_page.py <output directory>
"""

import os
import sys
from datetime import date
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
    from build_series import build_series
    from build_site import build_site

    # The suite's frozen clock; editions finished before it are left out (ADR-070).
    folder, today = Path(sys.argv[1]).resolve(), date(2026, 10, 6)
    print(build_site(docs_dir=folder, reference=today))
    build_series(folder, reference=today)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
