"""Copy to modules/<plugin_id>.py and register explicitly after review."""
import argparse
from modules.runtime import tool


def cli(argv):
    parser = argparse.ArgumentParser(prog="casebook example")
    sub = parser.add_subparsers(dest="command", required=True)
    sub.add_parser("doctor", help="inspect local requirements; no platform call")
    args = parser.parse_args(argv)
    if args.command == "doctor":
        # Optional tool: don't open the account directory or start a live job.
        print("ffmpeg profile override:", tool("ffmpeg") is not None)
    return 0
