"""
SeniorSync Prescription & Medicine Understanding Helper
Standalone CLI script and reusable engine for analyzing medicines and prescriptions.

Usage:
  python medicine_helper.py "What does Metformin 500mg do and when should I take it?"
  python medicine_helper.py --api-key YOUR_GEMINI_KEY "What does PO TID PC mean on my prescription?"
  python medicine_helper.py --image path/to/prescription.jpg --api-key YOUR_GEMINI_KEY
"""

import sys
import os
import argparse
import json

# Ensure UTF-8 output on Windows consoles
if hasattr(sys.stdout, "reconfigure"):
    sys.stdout.reconfigure(encoding="utf-8", errors="replace")

# Add backend directory to sys.path so services can be imported cleanly
BASE_DIR = os.path.dirname(os.path.abspath(__file__))
if BASE_DIR not in sys.path:
    sys.path.insert(0, BASE_DIR)

from services.medicine_assistant import understand_medicine_or_prescription

def main():
    parser = argparse.ArgumentParser(
        description="SeniorSync AI Prescription & Medicine Understanding Helper"
    )
    parser.add_argument(
        "query", 
        nargs="*", 
        default=["What is Amlovas 5mg and what does PO OD mean on my prescription?"],
        help="Medical or prescription question to analyze"
    )
    parser.add_argument(
        "--api-key", 
        dest="api_key",
        default="", 
        help="Google Gemini API key (optional, uses offline clinical knowledge if omitted)"
    )
    parser.add_argument(
        "--image", 
        dest="image_path", 
        default=None, 
        help="Path to an image file of a handwritten or printed prescription"
    )

    args = parser.parse_args()
    query_str = " ".join(args.query) if isinstance(args.query, list) else str(args.query)
    api_key = args.api_key or os.environ.get("GEMINI_API_KEY", "")

    image_bytes = None
    if args.image_path:
        if os.path.exists(args.image_path):
            with open(args.image_path, "rb") as f:
                image_bytes = f.read()
            print(f"Loaded image: {args.image_path} ({len(image_bytes)} bytes)")
        else:
            print(f"Warning: Image file not found at '{args.image_path}'. Analyzing text query only.")

    print("=" * 65)
    print("  SeniorSync - Prescription & Medicine Understanding AI")
    print("=" * 65)
    print(f"Query:   {query_str}")
    print(f"Mode:    {'Gemini Live AI' if api_key else 'Senior Clinical Knowledge Base (Offline)'}")
    print("-" * 65)

    result = understand_medicine_or_prescription(
        query=query_str,
        api_key=api_key,
        image_bytes=image_bytes
    )

    print("\n[EXPLANATION]")
    print(result["message_text"])

    print("\n[KEY TAKEAWAY]")
    print(result.get("simplified_summary", "None"))

    if result.get("key_points"):
        print("\n[IMPORTANT ACTION POINTS]")
        for pt in result["key_points"]:
            print(f" • {pt}")

    print("\n[SAFETY NOTICE]")
    print(result.get("safety_disclaimer", ""))

    print("\n[SOURCE]")
    print(result.get("ai_source", "Unknown"))
    print("=" * 65)

if __name__ == "__main__":
    main()
