"""Check that TLC broke the property a negative configuration names.

Each negative configuration says, in its comment lines, "it finds <Name> violated", a phrase that
may run across two lines; the first such phrase names the property TLC must break. TLC names a broken
invariant or action property, but reports a broken temporal property only as "Temporal
properties were violated". So the check accepts a temporal violation as the named one only where
the configuration's PROPERTIES lists that one property alone, and fails the file otherwise.

Usage: python3 check_negative.py <config> <tlc-output>
"""

import re
import sys
from pathlib import Path


def expected_name(config: str) -> str:
    comment = " ".join(
        line.lstrip("\\* ").strip() for line in config.splitlines() if line.startswith("\\*")
    )
    found = re.search(r"finds\s+(\w+)\s+violated", comment)
    if found is None:
        raise SystemExit("the configuration's comment names no property it finds violated")
    return found.group(1)


def listed_properties(config: str) -> list[str]:
    names: list[str] = []
    in_block = False
    for line in config.splitlines():
        stripped = line.strip()
        keyword = re.match(r"([A-Z_]+)(\s|$)", stripped)
        if keyword is not None:
            in_block = keyword.group(1) in ("PROPERTIES", "PROPERTY")
            if in_block:
                names.extend(stripped.split()[1:])
            continue
        if in_block and stripped and not stripped.startswith("\\*"):
            names.extend(stripped.split())
    return names


def verdict(config: str, output: str) -> str | None:
    """Return None where TLC broke the named property, else why not."""
    name = expected_name(config)
    if f"Invariant {name} is violated" in output:
        return None
    if f"Action property {name} is violated" in output:
        return None
    if "Temporal properties were violated" in output:
        listed = listed_properties(config)
        if listed == [name]:
            return None
        return (
            f"TLC broke a temporal property, but PROPERTIES lists {listed}, not {name} alone,"
            " so which one broke is unknown"
        )
    return f"TLC did not report {name} violated"


def main() -> None:
    if len(sys.argv) != 3:
        raise SystemExit(__doc__)
    config = Path(sys.argv[1]).read_text()
    output = Path(sys.argv[2]).read_text()
    problem = verdict(config, output)
    if problem is not None:
        raise SystemExit(f"{sys.argv[1]}: {problem}")
    print(f"{sys.argv[1]}: {expected_name(config)} violated, as required")


if __name__ == "__main__":
    main()
