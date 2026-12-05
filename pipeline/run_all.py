"""Run the complete Warmpath offline data pipeline end-to-end."""

import collect
import email_candidates
import email_verify
import enrich
import export_bundle
import normalise
import score_startups


def main() -> None:
    collect.main()
    normalise.main()
    enrich.main()
    email_candidates.main()
    email_verify.main()
    score_startups.main()
    export_bundle.main()


if __name__ == "__main__":
    main()
