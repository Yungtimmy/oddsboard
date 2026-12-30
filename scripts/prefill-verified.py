#!/usr/bin/env python3
"""Prefill eligibility, cash, catches and receipts verified from public pages."""

import json
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
SNAP = ROOT / "data" / "snapshot.json"

STANDARD = ["BR", "RU", "CU", "IR", "KP"]

PICO_COUNTRIES = [
    "US", "CA", "GB", "CH", "TR", "AL", "AD", "AM", "BA", "GE", "XK", "MD", "MC", "ME", "MK", "SM", "RS", "UA",
    "AT", "BE", "BG", "HR", "CY", "CZ", "DK", "EE", "FI", "FR", "DE", "GR", "HU", "IE", "IT", "LV", "LT", "LU", "MT", "NL", "PL", "PT", "RO", "SK", "SI", "ES", "SE",
    "IS", "LI", "NO",
]

NEBIUS_COUNTRIES = [
    "AR", "AU", "AT", "BE", "BG", "CA", "CL", "HR", "CY", "CZ", "DK", "EE", "FI", "FR", "DE", "GI", "GR", "IS", "IN", "ID", "IE", "IL", "IT", "JP", "LV", "LI", "LT", "LU", "MY", "MT", "MX", "ME", "MA", "NL", "NZ", "MK", "NO", "OM", "PL", "PT", "RO", "RS", "SG", "SK", "SI", "ZA", "KR", "ES", "SE", "CH", "TW", "TH", "GB", "US", "VG",
]


def receipt(field, quote, url, source="public-page", source_name=None):
    return {
        "field": field,
        "quote": quote,
        "sourceUrl": url,
        "source": source,
        "sourceName": source_name,
    }


def catch(kind, label):
    return {"kind": kind, "label": label}


def blank():
    return {
        "eligibilityScope": "unknown",
        "includeCountries": [],
        "includeRegions": [],
        "excludeCountries": [],
        "advertisedUsd": None,
        "rewardKinds": [],
        "catches": [],
        "noCostToEnter": None,
        "receipts": [],
    }


PATCHES = {
    "hackathon:https://coinstats.app/api/hackathon/": {
        "advertisedUsd": 50000,
        "rewardKinds": ["cash", "credits"],
        "eligibility": "Anyone 18 or older, anywhere the hackathon is legally allowed.",
        "eligibilityScope": "unknown",
        "noCostToEnter": True,
        "catches": [catch("age_limit", "Age limit")],
        "receipts": [
            receipt("prize", "Every track winner: $500 in USDC + 1 year of the CoinStats API Business plan", "https://coinstats.app/api/hackathon/"),
            receipt("advertised", "The total prize pool is $50K.", "https://coinstats.app/api/hackathon/"),
            receipt("deadline", "All deadlines are 23:59 UTC.", "https://coinstats.app/api/hackathon/"),
            receipt("eligibility", "Anyone 18 or older, anywhere the hackathon is legally allowed.", "https://coinstats.app/api/hackathon/"),
            receipt("catch:age_limit", "Anyone 18 or older, anywhere the hackathon is legally allowed.", "https://coinstats.app/api/hackathon/"),
            receipt("no_cost", "No. Registration is free, and the first 500 builders to activate get the Standard API plan free until March 1, 2027.", "https://coinstats.app/api/hackathon/"),
        ],
    },
    "bounty:https://cascadestudio.ai/competition": {
        "advertisedUsd": 100000,
        "rewardKinds": ["cash", "credits"],
        "receipts": [
            receipt("prize", "Four winners will be greenlit, each receiving a cash prize and a Cascade production package of credits and marketing support", "https://cascadestudio.ai/competition"),
            receipt("advertised", "$100,000", "https://cascadestudio.ai/competition"),
        ],
    },
    "hackathon:https://www.colosseum.com/eternal": {
        "rewardKinds": ["cash", "funding"],
        "eligibility": "All crypto developers and startup founders are welcome to participate when Eternal is open.",
        "receipts": [
            receipt("prize", "a $25,000 non-dilutive prize granted to the most innovative submission in each semi-annual round.", "https://www.colosseum.com/eternal"),
            receipt("prize", "considered for $250,000 in pre-seed funding", "https://www.colosseum.com/eternal"),
            receipt("eligibility", "All crypto developers and startup founders are welcome to participate when Eternal is open.", "https://www.colosseum.com/eternal"),
            receipt("deadline", "Start your sprint by Sat, Mar 20, 2027", "https://www.colosseum.com/eternal"),
        ],
    },
    "hackathon:https://machineage.devpost.com/": {
        "eligibility": "MACHINE AGE is open to participants worldwide.",
        "eligibilityScope": "worldwide",
        "region": "worldwide",
        "format": "remote",
        "noCostToEnter": None,
        "catches": [catch("age_limit", "Age limit"), catch("kyc", "KYC")],
        "receipts": [
            receipt("eligibility", "MACHINE AGE is open to participants worldwide.", "https://machineage.devpost.com/rules"),
            receipt("catch:age_limit", "Participants must be at least 18 years old, or have parental or legal guardian consent where legally permitted.", "https://machineage.devpost.com/rules"),
            receipt("catch:kyc", "Winners may be required to provide identity, payment and tax information before receiving prizes.", "https://machineage.devpost.com/rules"),
            receipt("prize", "$ 10,000 in cash", "https://machineage.devpost.com/"),
        ],
    },
    "hackathon:https://twilio.devpost.com/": {
        "eligibility": "Open worldwide except listed excluded countries, including Brazil, Russia, Cuba, Iran and North Korea.",
        "eligibilityScope": "exclude",
        "excludeCountries": STANDARD,
        "region": "worldwide",
        "format": "remote",
        "noCostToEnter": True,
        "catches": [catch("age_limit", "Age limit")],
        "receipts": [
            receipt("eligibility", "Individuals who are residents of, or Organizations domiciled in, a country, state, province or territory where the laws of the United States or local law prohibits participating or receiving a prize in the Hackathon (including, but not limited to, Brazil, province of Quebec, Russia, Crimea, Cuba, Iran, and North Korea and any other country which is comprehensively sanctioned by the U.S. Treasury’s Office of Foreign Assets Control)", "https://twilio.devpost.com/rules"),
            receipt("no_cost", "NO PURCHASE OR PAYMENT NECESSARY TO ENTER OR WIN.", "https://twilio.devpost.com/rules"),
            receipt("catch:age_limit", "Individuals who are at least the age of majority where they reside as of the time of entry", "https://twilio.devpost.com/rules"),
            receipt("deadline", "Registration Period and Submission Period: December 1, 2026 (9:00 am Pacific Time) – January 25, 2027 (5:00 pm Pacific Time)", "https://twilio.devpost.com/rules"),
        ],
    },
    "hackathon:https://cloud9.devpost.com/": {
        "eligibility": "Open worldwide except listed excluded countries, including Brazil, Russia, Cuba, Iran and North Korea.",
        "eligibilityScope": "exclude",
        "excludeCountries": STANDARD,
        "region": "worldwide",
        "format": "remote",
        "noCostToEnter": True,
        "catches": [catch("age_limit", "Age limit")],
        "receipts": [
            receipt("eligibility", "Individuals who are residents of, or Organizations domiciled in, a country, state, province or territory where the laws of the United States or local law prohibits participating or receiving a prize in the Hackathon (including, but not limited to, Brazil, Quebec, Russia, Crimea, Cuba, Iran, and North Korea and any other country which is comprehensively sanctioned by the U.S. Treasury’s Office of Foreign Assets Control)", "https://cloud9.devpost.com/rules"),
            receipt("no_cost", "NO PURCHASE OR PAYMENT NECESSARY TO ENTER OR WIN.", "https://cloud9.devpost.com/rules"),
            receipt("catch:age_limit", "Individuals who are at least the age of majority where they reside as of the time of entry", "https://cloud9.devpost.com/rules"),
            receipt("deadline", "Registration and Submission Period: November 17, 2026 (11:00 am Pacific Time) – January 12, 2027 (11:00 am Pacific Time)", "https://cloud9.devpost.com/rules"),
        ],
    },
    "hackathon:https://cognizant-agenticweb.devpost.com/": {
        "eligibility": "Open worldwide except listed excluded countries, including Brazil, Russia, Cuba, Iran and North Korea.",
        "eligibilityScope": "exclude",
        "excludeCountries": STANDARD,
        "region": "worldwide",
        "format": "remote",
        "noCostToEnter": True,
        "catches": [catch("age_limit", "Age limit")],
        "receipts": [
            receipt("eligibility", "Individuals who are residents of, or Organizations domiciled in, a country, state, province or territory where the laws of the United States or local law prohibits participating or receiving a prize in the Hackathon (including, but not limited to, Brazil, Quebec, Russia, Crimea, Cuba, Iran, and North Korea and any other country which is comprehensively sanctioned by the U.S. Treasury’s Office of Foreign Assets Control)", "https://cognizant-agenticweb.devpost.com/rules"),
            receipt("no_cost", "NO PURCHASE OR PAYMENT NECESSARY TO ENTER OR WIN.", "https://cognizant-agenticweb.devpost.com/rules"),
            receipt("catch:age_limit", "Individuals who are at least the age of majority where they reside as of the time of entry", "https://cognizant-agenticweb.devpost.com/rules"),
            receipt("deadline", "Submission Period: Wednesday, November 11, 2026 (8:00 pm Pacific Time) – Monday, January 11, 2027 (8:00 am Pacific Time)", "https://cognizant-agenticweb.devpost.com/rules"),
        ],
    },
    "bounty:https://superteam.fun/earn/listing/tokenpocket-holiday-creator-challenge": {
        "eligibility": "Global",
        "eligibilityScope": "worldwide",
        "region": "worldwide",
        "rewardKinds": ["cash"],
        "receipts": [
            receipt("eligibility", "\"region\":\"Global\"", "https://superteam.fun/api/listings/details/tokenpocket-holiday-creator-challenge", "public-api", "Superteam Earn API"),
        ],
    },
    "bounty:https://superteam.fun/earn/listing/build-station-winter-challenge-race-updates": {
        "eligibility": "Global",
        "eligibilityScope": "worldwide",
        "region": "worldwide",
        "rewardKinds": ["cash"],
        "receipts": [
            receipt("eligibility", "\"region\":\"Global\"", "https://superteam.fun/api/listings/details/build-station-winter-challenge-race-updates", "public-api", "Superteam Earn API"),
        ],
    },
}


def listing_base(**kwargs):
    row = {
        "organizer": None,
        "applyUrl": None,
        "rewardNote": None,
        "sharedPool": False,
        "count": None,
        "countLabel": None,
        "countSource": None,
        "countObservedAt": None,
        "format": "remote",
        "region": None,
        "bountyType": None,
        "ambassadorCategory": None,
        "payTypes": [],
        "paySummary": None,
        "requirements": None,
        "checkedByFirecrawl": False,
        "checkedAt": None,
        "deadlineKind": "date",
        **blank(),
    }
    row.update(kwargs)
    return row


NEW = [
    listing_base(
        id="hackathon:https://nebiusaibuilderhackathon.devpost.com/",
        category="hackathon",
        name="Nebius AI Builder Hackathon",
        host="Devpost",
        url="https://nebiusaibuilderhackathon.devpost.com/",
        rewardText="$50,000 cash, plus partner credits",
        rewardNote="$50,000 in cash prizes. Best Use awards also include Tavily and Composio credits.",
        rewardUsd=50000,
        count=3182,
        countLabel="participants",
        countSource="public-page",
        deadline="2027-03-11T20:00:00.000Z",
        eligibility="Residents of the eligible countries listed in the official rules, including Morocco and South Africa. Nigeria is not on that list.",
        eligibilityScope="include",
        includeCountries=NEBIUS_COUNTRIES,
        rewardKinds=["cash", "credits"],
        noCostToEnter=True,
        catches=[catch("age_limit", "Age limit")],
        receipts=[
            receipt("prize", "$ 50,000 in cash", "https://nebiusaibuilderhackathon.devpost.com/"),
            receipt("deadline", "Deadline: Mar 11, 2027 @ 12:00pm PST", "https://nebiusaibuilderhackathon.devpost.com/"),
            receipt("eligibility", "residents of one of the following countries: Argentina, Australia, Austria, Belgium, Bulgaria, Canada (excluding Quebec), Chile, Croatia, Cyprus, Czech Republic, Denmark, Estonia, Finland, France, Germany, Gibraltar, Greece, Iceland, India, Indonesia, Ireland, Israel, Italy, Japan, Latvia, Liechtenstein, Lithuania, Luxembourg, Malaysia, Malta, Mexico, Montenegro, Morocco, Netherlands, New Zealand, North Macedonia, Norway, Oman, Poland, Portugal, Romania, Serbia, Singapore, Slovakia, Slovenia, South Africa, South Korea, Spain, Sweden, Switzerland, Taiwan, Thailand, United Kingdom, United States of America, and Virgin Islands (U.S.)", "https://nebiusaibuilderhackathon.devpost.com/rules"),
            receipt("no_cost", "NO PURCHASE OR PAYMENT NECESSARY TO ENTER OR WIN.", "https://nebiusaibuilderhackathon.devpost.com/rules"),
            receipt("catch:age_limit", "Individuals who are at least the age of majority where they reside as of the time of entry", "https://nebiusaibuilderhackathon.devpost.com/rules"),
        ],
    ),
    listing_base(
        id="hackathon:https://pico-space-program.devpost.com/",
        category="hackathon",
        name="Build with AI - PICO Space Program",
        host="Devpost",
        url="https://pico-space-program.devpost.com/",
        rewardText="$66,000 cash, plus credits and perks",
        rewardNote="$66,000 in cash prizes. The page also lists $100,000 in credits, a Mac Mini and travel stipends.",
        rewardUsd=66000,
        advertisedUsd=None,
        count=2370,
        countLabel="participants",
        countSource="public-page",
        deadline="2027-02-01T20:00:00.000Z",
        eligibility="Legal residents of the United States, Canada excluding Quebec, the EU or EEA, the United Kingdom, Switzerland, Turkiye, and named European countries.",
        eligibilityScope="include",
        includeCountries=PICO_COUNTRIES,
        rewardKinds=["cash", "credits", "perks"],
        noCostToEnter=True,
        catches=[catch("age_limit", "Age limit"), catch("in_person", "In-person final")],
        receipts=[
            receipt("prize", "$ 66,000 in cash", "https://pico-space-program.devpost.com/"),
            receipt("deadline", "Deadline: Feb 1, 2027 @ 12:00pm PST", "https://pico-space-program.devpost.com/"),
            receipt("eligibility", "Open to individuals 18+ in the US, Canada (excl. Quebec), EU/EEA, UK, Switzerland, Türkiye, Albania, Andorra, Armenia, Bosnia and Herzegovina, Georgia, Kosovo, Moldova, Monaco, Montenegro, North Macedonia, San Marino, Serbia and Ukraine.", "https://pico-space-program.devpost.com/"),
            receipt("no_cost", "NO PURCHASE OR PAYMENT NECESSARY TO ENTER OR WIN.", "https://pico-space-program.devpost.com/rules"),
            receipt("catch:age_limit", "Ages 18+ only", "https://pico-space-program.devpost.com/"),
            receipt("catch:in_person", "will be invited to present their projects live at the PICO Space Program finale in California in February 2027", "https://pico-space-program.devpost.com/"),
        ],
    ),
    listing_base(
        id="hackathon:https://africoders.com/challenges/december-ai-build-challenge-38",
        category="hackathon",
        name="Africoders AI Build Challenge",
        host="africoders.com",
        url="https://africoders.com/challenges/december-ai-build-challenge-38",
        applyUrl="https://luma.com/0np2h0pp",
        rewardText="Prize not stated",
        rewardUsd=None,
        deadline=None,
        deadlineKind="unpublished",
        eligibility="Adult builders across Nigeria. Free to join. Ages 18+.",
        eligibilityScope="include",
        includeCountries=["NG"],
        noCostToEnter=True,
        catches=[catch("age_limit", "Age limit")],
        requirements="Project submissions are not open yet. Join requests are open on Luma and need host approval.",
        receipts=[
            receipt("eligibility", "A free, fully virtual AI hackathon across Nigeria, 18–20 January 2027.", "https://africoders.com/challenges/december-ai-build-challenge-38"),
            receipt("no_cost", "Free to participate. Open to people aged 18 or older.", "https://africoders.com/challenges/december-ai-build-challenge-38"),
            receipt("catch:age_limit", "Open to people aged 18 or older.", "https://africoders.com/challenges/december-ai-build-challenge-38"),
            receipt("deadline", "Project submissions are not open yet.", "https://africoders.com/challenges/december-ai-build-challenge-38"),
        ],
    ),
    listing_base(
        id="bounty:https://superteam.fun/earn/listing/ai-in-action-share-your-workflows-strategies-and-setups",
        category="bounty",
        name="AI in Action: Share Your Workflows, Strategies & Setups",
        organizer="Superteam Ukraine",
        host="Superteam Earn",
        url="https://superteam.fun/earn/listing/ai-in-action-share-your-workflows-strategies-and-setups",
        rewardText="750 USDG",
        rewardUsd=750,
        count=28,
        countLabel="submissions",
        countSource="public-api",
        deadline="2026-12-31T21:59:59.999Z",
        bountyType="Content",
        eligibility="This listing is only open for people in Ukraine.",
        eligibilityScope="include",
        includeCountries=["UA"],
        rewardKinds=["cash"],
        receipts=[
            receipt("prize", "Total Prize Pool: $750 USDG", "https://superteam.fun/earn/listing/ai-in-action-share-your-workflows-strategies-and-setups/"),
            receipt("eligibility", "This listing is only open for people in Ukraine", "https://superteam.fun/earn/listing/ai-in-action-share-your-workflows-strategies-and-setups/"),
            receipt("eligibility", "\"region\":\"Ukraine\"", "https://superteam.fun/api/listings/details/ai-in-action-share-your-workflows-strategies-and-setups", "public-api", "Superteam Earn API"),
            receipt("deadline", "\"deadline\":\"2026-12-31T21:59:59.999Z\"", "https://superteam.fun/api/listings/details/ai-in-action-share-your-workflows-strategies-and-setups", "public-api", "Superteam Earn API"),
        ],
    ),
    listing_base(
        id="bounty:https://superteam.fun/earn/listing/superteam-uk-internships-with-startups",
        category="bounty",
        name="Superteam UK Internships with Startups",
        organizer="Superteam UK",
        host="Superteam Earn",
        url="https://superteam.fun/earn/listing/superteam-uk-internships-with-startups",
        rewardText="1,000 USDG",
        rewardUsd=1000,
        count=0,
        countLabel="submissions",
        countSource="public-page",
        deadline="2027-02-13T23:59:59.000Z",
        bountyType="Content",
        eligibility="This listing is only open for people in United Kingdom.",
        eligibilityScope="include",
        includeCountries=["GB"],
        rewardKinds=["cash"],
        catches=[catch("unpaid_work", "Unpaid work required")],
        requirements="Interns complete at least 10 hours of work. Most placements are unpaid.",
        receipts=[
            receipt("prize", "1,000 USDG", "https://superteam.fun/earn/listing/superteam-uk-internships-with-startups/"),
            receipt("eligibility", "This listing is only open for people in United Kingdom", "https://superteam.fun/earn/listing/superteam-uk-internships-with-startups/"),
            receipt("catch:unpaid_work", "Most placements are unpaid, but successful interns can apply to this bounty for financial compensation.", "https://superteam.fun/earn/listing/superteam-uk-internships-with-startups/"),
            receipt("deadline", "\"deadline\":\"2027-02-13T23:59:59.000Z\"", "https://superteam.fun/api/listings/details/superteam-uk-internships-with-startups", "public-api", "Superteam Earn API"),
            receipt("eligibility", "\"region\":\"United Kingdom\"", "https://superteam.fun/api/listings/details/superteam-uk-internships-with-startups", "public-api", "Superteam Earn API"),
        ],
    ),
]


def main():
    snap = json.loads(SNAP.read_text())
    for item in snap["listings"]:
        for key, value in blank().items():
            item.setdefault(key, value)
        if item.get("rewardUsd") is not None and not item.get("rewardKinds"):
            item["rewardKinds"] = ["cash"]
        patch = PATCHES.get(item["id"])
        if not patch:
            # Eligibility that only says Online is a format, not a country rule.
            if item.get("eligibility") in ("Online", "Virtual"):
                item["eligibility"] = None
            continue
        item.update(patch)
    by_id = {item["id"]: index for index, item in enumerate(snap["listings"])}
    for item in NEW:
        if item["id"] in by_id:
            snap["listings"][by_id[item["id"]]] = item
        else:
            snap["listings"].append(item)
    snap["notice"] = (
        "Oddsboard shows who can enter, what the cash prize is, and the catches stated on the source. "
        "Unknown eligibility stays visible. Quotes appear only when they were read from the source page or a public API."
    )
    SNAP.write_text(json.dumps(snap, indent=2) + "\n")
    print("listings", len(snap["listings"]))


if __name__ == "__main__":
    main()
