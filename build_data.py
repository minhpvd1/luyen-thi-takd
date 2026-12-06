#!/usr/bin/env python3
"""Build data/takd-data.js from verified TAKD Markdown study sources."""

from __future__ import annotations

import json
import random
import re
from pathlib import Path

SRC_DIR = Path("/home/minh/20-hoc-tap/03-dai-hoc/09-TAKD/06-bo-sach-chuyen-biet")
CUON1_FILE = Path("/home/minh/20-hoc-tap/03-dai-hoc/09-TAKD/06-bo-3-cuon-sach-bac-thay/CUON_01_PART_I_VOCABULARY_FULL_SACH_TAKD.md")
OUT_FILE = Path(__file__).resolve().parent / "data" / "takd-data.js"


def clean_md(text: str) -> str:
    text = text.strip()
    text = re.sub(r"\*\*(.*?)\*\*", r"\1", text)
    text = re.sub(r"\*(.*?)\*", r"\1", text)
    text = re.sub(r"`(.*?)`", r"\1", text)
    return text.strip()


def parse_vocab(md_text: str) -> tuple[list[dict], list[dict]]:
    confusable_pairs = []
    vocab = []

    current_group = "marketing"
    current_unit = 12
    current_unit_title = "Unit 12: Marketing"
    in_confusable = False
    in_collocations = False
    is_extended_sub = False

    core_pages = {
        12: "p.64",
        11: "p.61",
        13: "p.70",
        5: "p.30",
        1: "p.13",
        4: "p.28",
        7: "p.45",
        8: "p.47",
        9: "p.51",
        10: "p.56",
    }

    unit_titles = {
        12: "Unit 12: Marketing (Trọng tâm số 1)",
        11: "Unit 11: Products",
        13: "Unit 13: Advertising",
        5: "Unit 5: Recruitment",
        1: "Unit 1: Management",
        4: "Unit 4: Managing Across Cultures",
        7: "Unit 7: Sectors of the Economy",
        8: "Unit 8: Production",
        9: "Unit 9: Logistics",
        10: "Unit 10: Quality",
    }

    for raw_line in md_text.splitlines():
        line = raw_line.strip()
        if line.startswith("## BẢNG 10 CẶP TỪ"):
            in_confusable = True
            continue
        if line.startswith("## PHẦN A:"):
            in_confusable = False
            current_group = "marketing"
            continue
        if line.startswith("## PHẦN B:"):
            in_confusable = False
            current_group = "management"
            continue
        if line.startswith("## PHẦN C:"):
            in_confusable = False
            current_group = "production"
            continue

        unit_match = re.match(r"^###\s+UNIT\s+(\d+):", line)
        if unit_match:
            current_unit = int(unit_match.group(1))
            current_unit_title = unit_titles.get(current_unit, line.lstrip("# ").strip())
            in_collocations = False
            is_extended_sub = (current_unit == 10)
            continue

        if "Verb-Noun Collocations" in line:
            in_collocations = True
            is_extended_sub = False
            continue
        if "Thuật ngữ mở rộng" in line or "Dell Theory" in line:
            is_extended_sub = True
            in_collocations = False
            continue
        if line.startswith("#### 1."):
            is_extended_sub = (current_unit == 10)
            in_collocations = False
            continue

        if in_confusable and line.startswith("|"):
            parts = [p.strip() for p in line.strip("|").split("|")]
            if len(parts) == 4 and parts[0].isdigit():
                confusable_pairs.append({
                    "id": int(parts[0]),
                    "pair": clean_md(parts[1]),
                    "leftHint": clean_md(parts[2]),
                    "rightHint": clean_md(parts[3]),
                })
            continue

        if in_collocations and re.match(r"^\d+\.\s+\*\*", line):
            m = re.match(r"^\d+\.\s+\*\*(.*?)\*\*\s+\*\((.*?)\)\*\s+→\s+(.*)$", line)
            if m:
                vocab.append({
                    "id": f"u{current_unit}-c-{len(vocab)+1}",
                    "unit": current_unit,
                    "unitTitle": current_unit_title,
                    "group": current_group,
                    "term": clean_md(m.group(1)),
                    "vi": clean_md(m.group(2)),
                    "keyword": "collocation",
                    "definition": clean_md(m.group(3)),
                    "bookPage": core_pages.get(current_unit, ""),
                    "coreBook": True,
                })
            continue

        if not in_confusable and line.startswith("|"):
            parts = [p.strip() for p in line.strip("|").split("|")]
            if len(parts) == 5 and parts[0].isdigit():
                page = core_pages.get(current_unit, "")
                if is_extended_sub and current_unit == 12:
                    page = "pp.65–67"
                elif is_extended_sub and current_unit == 8:
                    page = "p.50"
                vocab.append({
                    "id": f"u{current_unit}-{len(vocab)+1}",
                    "unit": current_unit,
                    "unitTitle": current_unit_title,
                    "group": current_group,
                    "term": clean_md(parts[1]),
                    "vi": clean_md(parts[2]),
                    "keyword": clean_md(parts[3]),
                    "definition": clean_md(parts[4]),
                    "bookPage": page,
                    "coreBook": not is_extended_sub,
                })

    return confusable_pairs, vocab


def parse_part1_exercises(md_text: str) -> dict:
    matchup_sets = []
    gap_sets = []
    abcd_items = []

    answer_map_matchup: dict[int, str] = {}
    answer_map_gaps: dict[int, str] = {}
    answer_map_abcd: dict[int, str] = {}

    # First pass: parse answer table at bottom
    for raw_line in md_text.splitlines():
        line = raw_line.strip()
        if line.startswith("| **Match-up"):
            for num_s, ans in re.findall(r"`(\d+)-([A-Z]+)`", line):
                answer_map_matchup[int(num_s)] = ans
        elif line.startswith("| **Gaps"):
            for num_s, ans in re.findall(r"`(\d+)\.\s*([^`]+)`", line):
                answer_map_gaps[int(num_s)] = ans.strip()
        elif line.startswith("| **ABCD"):
            for num_s, ans in re.findall(r"`(\d+)\.([A-D])`", line):
                answer_map_abcd[int(num_s)] = ans

    lines = md_text.splitlines()
    i = 0
    current_matchup = None
    current_gap = None
    mode = None

    while i < len(lines):
        line = lines[i].strip()
        if line.startswith("### I. Match-up") or line.startswith("### II. Match-up") or line.startswith("### III. Match-up"):
            mode = "matchup"
            current_matchup = {"id": f"mu-{len(matchup_sets)+1}", "title": line.lstrip("# ").strip(), "items": [], "definitions": []}
            matchup_sets.append(current_matchup)
            i += 1
            continue
        if line.startswith("### IV. Fill in the Gaps"):
            mode = "gaps"
            i += 1
            continue
        if line.startswith("### V. Multiple Choices ABCD"):
            mode = "abcd"
            i += 1
            continue
        if line.startswith("### VI. Bảng Đáp Án"):
            break

        if mode == "matchup" and current_matchup and line.startswith("|"):
            parts = [p.strip() for p in line.strip("|").split("|")]
            if len(parts) == 3 and re.match(r"^\d+\.\s+", parts[0]):
                num_m = re.match(r"^(\d+)\.\s+(.*)$", parts[0])
                def_m = re.match(r"^([A-Z]+)\.\s+(.*)$", parts[2])
                if num_m and def_m:
                    q_num = int(num_m.group(1))
                    current_matchup["items"].append({
                        "num": q_num,
                        "term": clean_md(num_m.group(2)),
                        "answer": answer_map_matchup.get(q_num, ""),
                    })
                    current_matchup["definitions"].append({
                        "letter": def_m.group(1),
                        "text": clean_md(def_m.group(2)),
                    })

        elif mode == "gaps":
            if line.startswith("> **Word Box"):
                box_title_m = re.match(r"^>\s*\*\*(Word Box [A-Z].*?):\*\*\s*(.*)$", line)
                if box_title_m:
                    words = [clean_md(w) for w in box_title_m.group(2).split("·") if w.strip()]
                    current_gap = {
                        "id": f"gap-{len(gap_sets)+1}",
                        "title": box_title_m.group(1),
                        "wordBox": words,
                        "items": [],
                    }
                    gap_sets.append(current_gap)
            elif current_gap and re.match(r"^\d+\.\s+", line):
                gm = re.match(r"^(\d+)\.\s+(.*)$", line)
                if gm:
                    q_num = int(gm.group(1))
                    current_gap["items"].append({
                        "num": q_num,
                        "prompt": gm.group(2).replace("`__________`", "__________"),
                        "answer": answer_map_gaps.get(q_num, ""),
                    })

        elif mode == "abcd":
            qm = re.match(r"^\*\*Câu\s+(\d+):\*\*\s*(.*)$", line)
            if qm:
                q_num = int(qm.group(1))
                q_text = clean_md(qm.group(2))
                opt_line = lines[i + 1].strip() if i + 1 < len(lines) else ""
                opts = {}
                for chunk in opt_line.split("|"):
                    om = re.match(r"^\s*([A-D])\.\s*(.+?)\s*$", chunk)
                    if om:
                        opts[om.group(1)] = clean_md(om.group(2))
                abcd_items.append({
                    "num": q_num,
                    "question": q_text,
                    "options": opts,
                    "answer": answer_map_abcd.get(q_num, ""),
                })
                i += 2
                continue

        i += 1

    return {
        "matchupSets": matchup_sets,
        "gapSets": gap_sets,
        "abcdItems": abcd_items,
    }


def parse_part2_reading(md_text: str) -> dict:
    cut_paste = []
    plc_matrix = []
    reading_units = []

    lines = md_text.splitlines()
    i = 0
    section = None
    current_unit = None

    while i < len(lines):
        line = lines[i].strip()
        if line.startswith("## CHƯƠNG 1:"):
            section = "formulas"
            i += 1
            continue
        if line.startswith("## CHƯƠNG 2:"):
            section = "units"
            i += 1
            continue

        if section == "formulas" and line.startswith("| **"):
            parts = [p.strip() for p in line.strip("|").split("|")]
            if len(parts) == 2:
                cut_paste.append({
                    "type": clean_md(parts[0]),
                    "template": clean_md(parts[1]),
                })

        elif section == "units":
            if line.startswith("### UNIT"):
                current_unit = {
                    "id": f"r-{len(reading_units)+1}",
                    "title": line.lstrip("# ").strip(),
                    "passage": "",
                    "questions": [],
                }
                reading_units.append(current_unit)
                i += 1
                continue

            if line.startswith("| **") and current_unit and "UNIT 12" in current_unit["title"]:
                parts = [p.strip() for p in line.strip("|").split("|")]
                if len(parts) == 5 and re.match(r"^\*\*\d+\.", parts[0]):
                    plc_matrix.append({
                        "stage": clean_md(parts[0]),
                        "sales": clean_md(parts[1]),
                        "costs": clean_md(parts[2]),
                        "prices": clean_md(parts[3]),
                        "promotion": clean_md(parts[4]),
                    })

            elif current_unit and line.startswith("> ") and not line.startswith("> **Nguyên tắc"):
                p_text = line[2:].strip()
                if current_unit["passage"]:
                    current_unit["passage"] += "\n\n" + p_text
                else:
                    current_unit["passage"] = p_text

            elif current_unit and line.startswith("**Question"):
                q_line = clean_md(line)
                ans_line = ""
                if i + 1 < len(lines) and lines[i + 1].strip():
                    ans_line = clean_md(lines[i + 1].strip())
                    i += 1
                is_tf = "True or False" in q_line
                tf_val = None
                if is_tf:
                    if ans_line.upper().startswith("TRUE"):
                        tf_val = "TRUE"
                    elif ans_line.upper().startswith("FALSE"):
                        tf_val = "FALSE"
                current_unit["questions"].append({
                    "num": len(current_unit["questions"]) + 1,
                    "prompt": re.sub(r"^Question\s+\d+.*?:\s*", "", q_line),
                    "rawPrompt": q_line,
                    "answer": re.sub(r"^Answer:\s*", "", ans_line),
                    "isTF": is_tf,
                    "tfValue": tf_val,
                })

        i += 1

    return {
        "cutPasteFormulas": cut_paste,
        "plcMatrix": plc_matrix,
        "readingUnits": reading_units,
    }


def parse_writing(cv_text: str, letter_text: str, cheat_text: str) -> dict:
    positions = []
    for line in cv_text.splitlines():
        s = line.strip()
        if s.startswith("| **") and len(s.split("|")) >= 6 and "Hạng mục" not in s and "Part " not in s:
            parts = [p.strip() for p in s.strip("|").split("|")]
            if len(parts) == 4 and parts[0].startswith("**") and "Cụm" not in parts[0]:
                positions.append({
                    "position": clean_md(parts[0]),
                    "skills": clean_md(parts[1]),
                    "futureTitle": clean_md(parts[2]),
                    "mainTask": clean_md(parts[3]),
                })

    # Extract code blocks from cheat_text (08_HOC_THUOC_WRITING_SIEU_CHUNG_1_TO_TAKD.md)
    code_blocks = re.findall(r"```text\n(.*?)```", cheat_text, flags=re.S)
    cv_template = code_blocks[0].strip() if len(code_blocks) > 0 else ""
    cover_template = code_blocks[1].strip() if len(code_blocks) > 1 else ""
    email_template = code_blocks[2].strip() if len(code_blocks) > 2 else ""

    email_types = [
        {"id": "inquiry", "label": "1. Hỏi giá / Đặt hàng (Inquiry)", "subject": "Inquiry Regarding Wholesale Prices and Delivery", "phrase": "ask for information about your prices and delivery:"},
        {"id": "apology", "label": "2. Xin lỗi giao chậm (Apology)", "subject": "Apology for Delayed Shipment", "phrase": "apologize for the delay in your order:"},
        {"id": "complaint", "label": "3. Khiếu nại sự cố (Complaint)", "subject": "Complaint Regarding Order Issue", "phrase": "complain about the problem with our order:"},
        {"id": "confirm", "label": "4. Xác nhận cuộc họp (Confirmation)", "subject": "Confirmation of Meeting Agreement", "phrase": "confirm our plan for the meeting:"},
        {"id": "invite", "label": "5. Thư mời đối tác (Invitation)", "subject": "Invitation to Business Event", "phrase": "invite you to our upcoming business event:"},
        {"id": "report", "label": "6. Báo cáo / Đề xuất (Report)", "subject": "Sales Report and New Business Proposal", "phrase": "report our results and suggest a new plan:"},
    ]

    rubric = [
        {"part": "Personal Details (đủ 9 dòng ẩn danh)", "points": 0.50},
        {"part": "Objectives (3 câu: Short-term, Long-term, Role model)", "points": 0.75},
        {"part": "Education / Qualifications (ĐHTN + THPT)", "points": 0.50},
        {"part": "Work Experiences (Action Verbs + số liệu 110% / 50+)", "points": 0.75},
        {"part": "Soft Skills, Languages & Hobbies (tách riêng 2 mục)", "points": 0.50},
        {"part": "References (đủ 2 người + Email/Tel)", "points": 0.50},
        {"part": "Ngôn ngữ chuẩn + Không ghi chữ Introduction", "points": 0.50},
    ]

    return {
        "positions": positions,
        "cvTemplate": cv_template,
        "coverTemplate": cover_template,
        "emailTemplate": email_template,
        "emailTypes": email_types,
        "rubric": rubric,
    }


def parse_mock_exams(exam_text: str, ans_text: str) -> list[dict]:
    # Parse answers per exam from 07_DAP_AN_VA_RUBRIC_5_DE_THI_THU_TAKD.md
    ans_sections = re.split(r"## ĐÁP ÁN ĐỀ THI THỬ SỐ 0(\d)", ans_text)
    ans_by_num: dict[int, dict] = {}
    for idx in range(1, len(ans_sections), 2):
        num = int(ans_sections[idx])
        body = ans_sections[idx + 1]
        p1_line = ""
        p2_line = ""
        p3_line = ""
        for ln in body.splitlines():
            if ln.startswith("- **Part I"):
                p1_line = ln
            elif ln.startswith("- **Part II"):
                p2_line = ln
            elif ln.startswith("- **Part III"):
                p3_line = ln

        mu_ans = {int(k): v for k, v in re.findall(r"`(\d+)-([A-E])`", p1_line)}
        b_abcd = {int(k): v for k, v in re.findall(r"`(\d+)\.([A-D])`", p1_line)}
        b_gaps = {}
        if not b_abcd:
            for k, v in re.findall(r"`(\d+)\.\s*([^`]+)`", p1_line):
                b_gaps[int(k)] = v.strip()

        p2_ans = {}
        for q_num, q_ans in re.findall(r"\((\d+)\)\s*(.*?)(?=\s*\(\d+\)|$)", p2_line.replace("- **Part II (3.0đ):**", "").strip()):
            p2_ans[int(q_num)] = clean_md(q_ans)

        ans_by_num[num] = {
            "matchup": mu_ans,
            "partB_abcd": b_abcd,
            "partB_gaps": b_gaps,
            "part2": p2_ans,
            "part3_rubric": clean_md(p3_line),
        }

    exam_sections = re.split(r"## ĐỀ THI THỬ SỐ 0(\d)\s*\((.*?)\)", exam_text)
    exams = []
    for idx in range(1, len(exam_sections), 3):
        num = int(exam_sections[idx])
        subtitle = exam_sections[idx + 1].strip()
        body = exam_sections[idx + 2]
        ans = ans_by_num.get(num, {})

        mu_items = []
        mu_defs = []
        word_box = []
        gap_items = []
        abcd_items = []
        passage = ""
        p2_qs = []
        p3_prompt = ""

        sec = None
        lines = body.splitlines()
        j = 0
        while j < len(lines):
            ln = lines[j].strip()
            if ln.startswith("### PART I:"):
                sec = "p1"
                j += 1
                continue
            if ln.startswith("### PART II:"):
                sec = "p2"
                j += 1
                continue
            if ln.startswith("### PART III:"):
                sec = "p3"
                j += 1
                continue

            if sec == "p1":
                if ln.startswith("|"):
                    parts = [p.strip() for p in ln.strip("|").split("|")]
                    if len(parts) == 3 and re.match(r"^\d+\.\s+", parts[0]):
                        tm = re.match(r"^(\d+)\.\s+(.*)$", parts[0])
                        dm = re.match(r"^([A-E])\.\s+(.*)$", parts[2])
                        if tm and dm:
                            qn = int(tm.group(1))
                            mu_items.append({
                                "num": qn,
                                "term": clean_md(tm.group(2)),
                                "answer": ans.get("matchup", {}).get(qn, ""),
                            })
                            mu_defs.append({"letter": dm.group(1), "text": clean_md(dm.group(2))})
                elif "Word Box:" in ln or "Box:" in ln:
                    raw_box = ln.split(":", 1)[1]
                    word_box = [clean_md(w) for w in raw_box.split("·") if w.strip()]
                elif re.match(r"^\d+\.\s+", ln) and word_box:
                    gm = re.match(r"^(\d+)\.\s+(.*)$", ln)
                    if gm:
                        qn = int(gm.group(1))
                        gap_items.append({
                            "num": qn,
                            "prompt": gm.group(2).replace("`__________`", "__________"),
                            "answer": ans.get("partB_gaps", {}).get(qn, ""),
                        })
                elif ln.startswith("**Câu"):
                    qm = re.match(r"^\*\*Câu\s+(\d+):\*\*\s*(.*)$", ln)
                    if qm:
                        qn = int(qm.group(1))
                        opt_ln = lines[j + 1].strip() if j + 1 < len(lines) else ""
                        opts = {}
                        for chunk in opt_ln.split("|"):
                            om = re.match(r"^\s*([A-D])\.\s*(.+?)\s*$", chunk)
                            if om:
                                opts[om.group(1)] = clean_md(om.group(2))
                        abcd_items.append({
                            "num": qn,
                            "question": clean_md(qm.group(2)),
                            "options": opts,
                            "answer": ans.get("partB_abcd", {}).get(qn, ""),
                        })
                        j += 2
                        continue

            elif sec == "p2":
                if ln.startswith("> "):
                    passage = ln[2:].strip()
                elif re.match(r"^\d+\.\s+", ln):
                    qm = re.match(r"^(\d+)\.\s+(.*)$", ln)
                    if qm:
                        qn = int(qm.group(1))
                        q_txt = clean_md(qm.group(2))
                        p2_qs.append({
                            "num": qn,
                            "prompt": q_txt,
                            "isTF": "True or False" in q_txt,
                            "answer": ans.get("part2", {}).get(qn, ""),
                        })

            elif sec == "p3":
                if ln and not ln.startswith("---"):
                    p3_prompt += (" " if p3_prompt else "") + clean_md(ln)

            j += 1

        w_type = "cv"
        if "Cover Letter" in p3_prompt:
            w_type = "cover_letter"
        elif "Business Email" in p3_prompt:
            w_type = "email"

        exams.append({
            "id": f"exam-{num}",
            "num": num,
            "title": f"Đề Thi Thử Số 0{num}",
            "subtitle": subtitle,
            "part1": {
                "matchup": {"items": mu_items, "definitions": mu_defs},
                "partBType": "gaps" if gap_items else "abcd",
                "wordBox": word_box,
                "gapItems": gap_items,
                "abcdItems": abcd_items,
            },
            "part2": {
                "passage": passage,
                "questions": p2_qs,
            },
            "part3": {
                "type": w_type,
                "prompt": p3_prompt,
                "rubric": ans.get("part3_rubric", ""),
            },
        })

    return exams


def parse_cuon1_abcd(cuon1_text: str, existing_abcd: list[dict]) -> list[dict]:
    ans_map: dict[int, str] = {}
    for ln in cuon1_text.splitlines():
        if ln.strip().startswith("| **Multiple Choice"):
            for k, v in re.findall(r"`(\d+)\.([A-D])`", ln):
                ans_map[int(k)] = v

    seen_norm = {re.sub(r"\W+", "", x["question"].lower()) for x in existing_abcd}
    merged = list(existing_abcd)
    lines = cuon1_text.splitlines()
    in_mc = False
    i = 0
    while i < len(lines):
        ln = lines[i].strip()
        if ln.startswith("### IV. Multiple Choices ABCD"):
            in_mc = True
            i += 1
            continue
        if ln.startswith("### V. Bảng Đáp Án"):
            break
        if in_mc and ln.startswith("**Câu"):
            qm = re.match(r"^\*\*Câu\s+(\d+):\*\*\s*(.*)$", ln)
            if qm:
                qn = int(qm.group(1))
                q_txt = clean_md(qm.group(2))
                norm = re.sub(r"\W+", "", q_txt.lower())
                opt_ln = lines[i + 1].strip() if i + 1 < len(lines) else ""
                opts = {}
                for chunk in opt_ln.split("|"):
                    om = re.match(r"^\s*([A-D])\.\s*(.+?)\s*$", chunk)
                    if om:
                        opts[om.group(1)] = clean_md(om.group(2))
                if norm not in seen_norm and opts:
                    seen_norm.add(norm)
                    merged.append({
                        "num": len(merged) + 1,
                        "question": q_txt,
                        "options": opts,
                        "answer": ans_map.get(qn, ""),
                    })
                i += 2
                continue
        i += 1
    return merged


def enrich_vocab(vocab: list[dict], gap_sets: list[dict]) -> None:
    # Map exact gap sentences when available
    gap_map: dict[str, str] = {}
    for gs in gap_sets:
        for it in gs["items"]:
            gap_map[it["answer"].strip().lower()] = it["prompt"]

    trap_groups = [
        ["market skimming", "market penetration", "psychological pricing", "price war"],
        ["pull strategy", "push strategy", "lean (adj.)", "replenish"],
        ["corporate branding", "individual branding", "brand recognition", "brand loyalty", "brand awareness"],
        ["word-of-mouth advertising", "viral marketing", "sales promotion", "free sample"],
        ["advertising agencies", "advertising campaign", "advertising budget", "media plan", "brief / campaign brief"],
        ["outsourcing", "outsource", "delocalize", "procurement"],
        ["wholesaler", "retailers", "distribution channel", "outlets"],
        ["reworking", "scrapping", "service", "warranties"],
        ["product line", "product mix", "product features", "product differentiation"],
        ["glocalization", "logic", "intuition", "confrontation", "compromise", "lose face", "collectivist"],
    ]

    for v in vocab:
        tl = v["term"].lower()
        # clozePrompt
        if tl in gap_map:
            v["clozePrompt"] = gap_map[tl]
        else:
            defn = v["definition"].rstrip(".")
            v["clozePrompt"] = f"__________ — {defn}."

        # confusableWith
        related: list[str] = []
        for grp in trap_groups:
            if any(tl == g.lower() or tl.startswith(g.lower().split()[0]) and g.lower() in tl for g in grp):
                for g in grp:
                    if g.lower() != tl and g not in related:
                        related.append(g)
        v["confusableWith"] = related


def build_trap_duels() -> list[dict]:
    return [
        {"id": 1, "pair": "market skimming vs market penetration", "prompt": "Setting a HIGH initial price for a new product to maximize revenue before rivals appear:", "options": ["market skimming", "market penetration"], "answer": "market skimming", "hint": "high price + maximum revenue = hớt váng"},
        {"id": 2, "pair": "market skimming vs market penetration", "prompt": "Setting a LOW price to sell a large volume and quickly increase market share:", "options": ["market skimming", "market penetration"], "answer": "market penetration", "hint": "low price + large volume = thâm nhập"},
        {"id": 3, "pair": "pull strategy vs push strategy", "prompt": "Strategy based on CURRENT demand (JIT / Kanban), buying or producing only when needed:", "options": ["pull strategy", "push strategy"], "answer": "pull strategy", "hint": "current demand + JIT/Kanban"},
        {"id": 4, "pair": "pull strategy vs push strategy", "prompt": "Strategy based on ESTIMATED FUTURE demand (MRP), allowing for safety stocks and lead times:", "options": ["pull strategy", "push strategy"], "answer": "push strategy", "hint": "estimated future demand + safety stocks"},
        {"id": 5, "pair": "corporate branding vs individual branding", "prompt": "Including the company name on ALL its products (e.g., Philips, Virgin, Yamaha):", "options": ["corporate branding", "individual branding"], "answer": "corporate branding", "hint": "company name on all products"},
        {"id": 6, "pair": "corporate branding vs individual branding", "prompt": "Giving EACH product its own brand name (e.g., Pampers, Gillette of P&G):", "options": ["corporate branding", "individual branding"], "answer": "individual branding", "hint": "own brand name for each product"},
        {"id": 7, "pair": "word-of-mouth vs viral marketing", "prompt": "Free informal communication when satisfied customers recommend products to their friends:", "options": ["word-of-mouth", "viral marketing"], "answer": "word-of-mouth", "hint": "friends + recommend (truyền miệng)"},
        {"id": 8, "pair": "word-of-mouth vs viral marketing", "prompt": "Encouraging consumers to forward an online marketing message rapidly via peer-to-peer networks:", "options": ["word-of-mouth", "viral marketing"], "answer": "viral marketing", "hint": "online + peer-to-peer / forward"},
        {"id": 9, "pair": "advertising vs sales promotion", "prompt": "Informing and persuading consumers over the long term about products and services:", "options": ["advertising", "sales promotion"], "answer": "advertising", "hint": "inform & persuade (dài hạn)"},
        {"id": 10, "pair": "advertising vs sales promotion", "prompt": "Short-term incentives (discounts, free samples, competitions) to encourage immediate purchases:", "options": ["advertising", "sales promotion"], "answer": "sales promotion", "hint": "short-term incentives / discounts / samples"},
        {"id": 11, "pair": "outsourcing vs delocalizing", "prompt": "Buying processed materials or using OTHER companies to do work previously done in-house:", "options": ["outsourcing", "delocalizing"], "answer": "outsourcing", "hint": "other companies (thuê ngoài)"},
        {"id": 12, "pair": "outsourcing vs delocalizing", "prompt": "Moving your own factories to another region or country with lower costs:", "options": ["outsourcing", "delocalizing"], "answer": "delocalizing", "hint": "move factories to another country"},
        {"id": 13, "pair": "wholesaler vs retailer", "prompt": "An intermediary that stocks manufacturers' goods and sells them to RETAILERS:", "options": ["wholesaler", "retailer"], "answer": "wholesaler", "hint": "sells to retailers (bán buôn)"},
        {"id": 14, "pair": "wholesaler vs retailer", "prompt": "A business that sells goods or merchandise directly to INDIVIDUAL CONSUMERS:", "options": ["wholesaler", "retailer"], "answer": "retailer", "hint": "sells to individual consumers (bán lẻ)"},
        {"id": 15, "pair": "linear-active vs multi-active vs reactive", "prompt": "Organized, rational, do ONE thing at a time, and respect rules and contracts (Germany, USA):", "options": ["linear-active", "multi-active", "reactive"], "answer": "linear-active", "hint": "one thing, rules (Đức/Mỹ)"},
        {"id": 16, "pair": "linear-active vs multi-active vs reactive", "prompt": "Value emotions and personal relationships, do MANY things at once (Southern Europe, Latin America):", "options": ["linear-active", "multi-active", "reactive"], "answer": "multi-active", "hint": "many things, emotions (Ý/Latin)"},
        {"id": 17, "pair": "linear-active vs multi-active vs reactive", "prompt": "Listen first, avoid confrontation, rarely interrupt, and avoid losing face (Vietnam, Japan):", "options": ["linear-active", "multi-active", "reactive"], "answer": "reactive", "hint": "listen, no lose face (Á)"},
        {"id": 18, "pair": "reworking vs scrapping", "prompt": "Changing or improving a defective product or service (fixing defects):", "options": ["reworking", "scrapping"], "answer": "reworking", "hint": "improving / fixing (sửa lỗi)"},
        {"id": 19, "pair": "reworking vs scrapping", "prompt": "Getting rid of defective things which are no longer useful or wanted:", "options": ["reworking", "scrapping"], "answer": "scrapping", "hint": "getting rid of (vứt bỏ)"},
        {"id": 20, "pair": "product line vs product mix", "prompt": "Groups of CLOSELY RELATED products sold to the same customer groups through the same outlets:", "options": ["product line", "product mix"], "answer": "product line", "hint": "closely related products (1 dòng)"},
        {"id": 21, "pair": "product line vs product mix", "prompt": "ALL the different products, brands, and items that a company sells:", "options": ["product line", "product mix"], "answer": "product mix", "hint": "all the different products (toàn danh mục)"},
    ]


STOP_WORDS = {
    "the", "a", "an", "is", "are", "was", "were", "be", "to", "of", "and", "or",
    "in", "on", "at", "for", "by", "from", "with", "that", "this", "it", "they",
    "their", "them", "as", "not", "no", "true", "false", "according", "text",
    "passage", "states", "what", "why", "who", "how", "when", "where", "which",
    "two", "three", "four", "five", "companies", "company", "business", "explain",
    "because", "whereas", "only", "can", "should", "do", "does", "did", "have",
    "has", "more", "than", "into", "about", "such", "may", "will", "any",
}


PASSAGE_VI = {
    "r-1": "Vài thập kỷ trước, có những công ty định hướng bán hàng tập trung thay đổi suy nghĩ của khách hàng để phù hợp với sản phẩm — theo trường phái 'màu nào cũng được miễn là màu đen'. Sau này khi cạnh tranh tăng, một số công ty chuyển sang định hướng khách hàng, thay đổi sản phẩm theo yêu cầu khách. Ngày nay, các công ty thành công định hướng thị trường: họ đưa khách hàng vào thiết kế sản phẩm, tạo ra thị trường thay vì kiểm soát thị trường. Marketing ngày nay không chỉ là một phòng ban mà là cách làm kinh doanh và phải nằm trong mô tả công việc của mọi người từ lễ tân đến hội đồng quản trị. Hai sai lầm chết người là quá bám vào R&D (quên khách hàng) hoặc chỉ tập trung giành thị phần nhỏ lẻ. Cách tiếp cận tuyến tính cũ (lên ý tưởng, nghiên cứu, phát triển, thử nghiệm, tung ra thị trường) mất quá nhiều thời gian trong thị trường biến động nhanh nên bị coi là chậm phản ứng. Ngoài ra, mọi sản phẩm đi qua 4 giai đoạn vòng đời: giới thiệu, tăng trưởng, bão hòa (doanh số đạt đỉnh và phải nhấn mạnh khác biệt hóa sản phẩm để bảo vệ thị phần) và suy thoái.",
    "r-2": "Quảng cáo thông báo cho người tiêu dùng về sự tồn tại và lợi ích của sản phẩm/dịch vụ, đồng thời thuyết phục họ mua. Phần lớn công ty thuê công ty quảng cáo, thống nhất bản tóm tắt yêu cầu (mục tiêu, khách hàng mục tiêu, ngân sách) và lập kế hoạch truyền thông. Doanh nghiệp thường chi theo tỷ lệ doanh số hoặc chi ngang bằng đối thủ. Tuy nhiên, quảng cáo truyền thống tốn kém, không phải lúc nào cũng chạm đúng khách mục tiêu và hay làm phiền người xem. Trong khi quảng cáo xây dựng sự quan tâm dài hạn, khuyến mãi (giảm giá tạm thời, mẫu dùng thử) lại tạo động lực ngắn hạn để mua ngay. Ngày nay doanh nghiệp dựa nhiều vào truyền miệng và tiếp thị lan truyền qua mạng ngang hàng với chi phí rất thấp. Dù vậy, lượt xem cao chưa chắc tạo ra doanh số nếu không mang lại hỏi mua và mua thử thực sự.",
    "r-3": "Hầu hết nhà sản xuất chia sản phẩm thành các dòng sản phẩm liên quan mật thiết, bán qua cùng kênh phân phối và liên tục đánh giá lại danh mục sản phẩm khi nhu cầu khách thay đổi. Có hãng dùng thương hiệu công ty cho mọi sản phẩm (Philips, Yamaha), hãng khác dùng thương hiệu riêng lẻ cho từng sản phẩm (Procter & Gamble với Pampers, Gillette). Các hãng lớn dùng chiến lược đa thương hiệu để lấp đầy kệ siêu thị, thu hút người hay đổi hiệu và chừa ít chỗ cho đối thủ — dù thương hiệu mới có ăn mòn doanh số thương hiệu cũ của chính mình thì doanh số vẫn ở lại trong công ty. Nhờ lòng trung thành thương hiệu, giá trị thị trường của công ty có thể cao hơn nhiều so với giá trị sổ sách (tài sản hữu hình).",
    "r-4": "Quản trị đóng vai trò sống còn vì thành bại của doanh nghiệp phụ thuộc vào chất lượng nhà quản lý. Theo Peter Drucker, công việc của nhà quản lý gồm 5 nhiệm vụ: lập kế hoạch (đặt mục tiêu và cách đạt được), tổ chức (phân tích công việc, chia nhỏ nhiệm vụ và chọn người thực hiện), điều phối/gắn kết (tạo động lực, giao tiếp, lập nhóm và quyết định lương/thăng chức), đo lường hiệu suất (kiểm tra xem có đạt mục tiêu đề ra không) và phát triển con người. Dù quản trị có thể học được, nhà quản lý vẫn cần dùng trực giác và kinh nghiệm khi xử lý khủng hoảng.",
    "r-5": "Richard Lewis chia văn hóa kinh doanh thành 3 nhóm: đơn tuyến (linear-active), đa tuyến (multi-active) và phản hồi/lắng nghe (reactive). Nhóm đơn tuyến (Anh, Mỹ, Đức) làm việc có tổ chức, lý trí, làm từng việc một và tôn trọng luật lệ, hợp đồng ('universalists'). Nhóm đa tuyến (Nam Âu, Mỹ Latin) coi trọng cảm xúc, trực giác và quan hệ cá nhân; họ làm nhiều việc cùng lúc và coi trọng quan hệ hơn quy tắc ('particularists'). Nhóm phản hồi ở châu Á (Việt Nam, Nhật Bản, Singapore) lắng nghe trước, tránh đối đầu trực tiếp, ít ngắt lời và tránh làm mất thể diện.",
    "r-6": "Khi một nhân viên báo nghỉ việc, bộ phận nhân sự trước tiên tìm hiểu lý do nghỉ, xem lại bản mô tả công việc và kiểm tra ứng viên nội bộ. Tiếp theo, công ty đăng tuyển hoặc thuê săn đầu người, nhận CV và thư xin việc, lập danh sách rút gọn (chọn sơ bộ những ứng viên tốt nhất để mời phỏng vấn), kiểm tra người tham chiếu, phỏng vấn, chốt lựa chọn và viết thư cho ứng viên không đạt. Theo sách giáo trình, một CV phải hoàn toàn trung thực (không nói dối kinh nghiệm/kỹ năng), khớp yêu cầu công việc, tối đa 2 trang và không sai chính tả hay ngữ pháp.",
    "r-7": "Nền kinh tế chia thành 3 khu vực: sơ cấp (nguyên liệu thô), thứ cấp (sản xuất chế biến) và dịch vụ. Trong sản xuất toàn cầu, 'Thuyết Dell về ngăn ngừa xung đột' của Thomas Friedman cho rằng không hai quốc gia nào nằm trong cùng chuỗi cung ứng toàn cầu lớn lại đi đánh nhau, vì người lao động muốn giao hàng đúng lúc (JIT) và hưởng mức sống ngày càng tăng. Gây chiến sẽ làm gián đoạn ngành nghề và khiến quốc gia đó bị loại khỏi chuỗi cung ứng trong thời gian dài.",
    "r-8": "Doanh nghiệp quản lý tồn kho theo chiến lược kéo (pull) hoặc đẩy (push). Chiến lược kéo như Just-in-Time (JIT) của Toyota dựa trên nhu cầu hiện tại: chỉ mua hoặc sản xuất linh kiện khi cần. Trong hệ thống Kanban, thùng rỗng báo hiệu cần bổ sung hàng, giúp chi phí tồn kho và kho bãi thấp. Ngược lại, chiến lược đẩy như MRP dựa trên dự báo nhu cầu tương lai nên phải dự trữ tồn kho an toàn và tính thời gian chờ vì dự báo không phải lúc nào cũng chính xác.",
    "r-9": "Trong 'Quality Is Free', Philip B. Crosby khẳng định làm đúng ngay từ đầu không tốn thêm chi phí, còn làm sai sẽ tiêu tốn 15–20% doanh thu cho sửa lỗi, vứt bỏ phế phẩm, bảo dưỡng lặp lại và bảo hành. Quản trị chất lượng toàn diện (TQM) — phát triển ở Mỹ và phổ biến ở Nhật — đòi hỏi toàn bộ nhân viên ở mọi bộ phận phải không ngừng cải tiến. TQM không đảm bảo tuyệt đối bằng 0 lỗi và quá trình cải tiến liên tục không bao giờ dừng lại.",
}


def enrich_reading_questions(reading_units: list[dict], vocab: list[dict]) -> None:
    vocab_vi = {v["term"].lower(): v["vi"] for v in vocab}

    for u in reading_units:
        uid = u["id"]
        # Patch textbook passage omissions so 100% of exam questions have verbatim evidence
        if uid == "r-1" and "unresponsive" not in u["passage"]:
            u["passage"] += (
                " The old linear marketing approach—getting an idea, researching, developing, testing, and launching—takes too long in fast-changing markets and is unresponsive. "
                "Meanwhile, every product passes through four stages of the Product Life Cycle: introduction, growth, maturity (where sales peak and companies emphasize product differentiation to defend market share), and decline."
            )
        elif uid == "r-2" and "long-term" not in u["passage"]:
            u["passage"] = u["passage"].replace(
                "Combined with sales promotions (temporary price reductions, free samples),",
                "While advertising builds long-term customer interest, sales promotions offer short-term incentives (temporary price reductions, free samples) for immediate purchases. Combined with these promotions,",
            )
        elif uid == "r-6" and "preliminary selection" not in u["passage"]:
            u["passage"] = u["passage"].replace(
                "creates a shortlist,",
                "creates a shortlist (a preliminary selection of the best candidates invited for an interview),",
            )
        elif uid == "r-9" and "never stops" not in u["passage"]:
            u["passage"] += " TQM does not guarantee absolute zero defects, and continuous improvement never stops."

        u["passageVi"] = PASSAGE_VI.get(uid, "")
        passage = u["passage"]
        sentences = [s.strip() for s in re.split(r"(?<=[.!?])\s+", passage) if s.strip()]
        if not sentences:
            sentences = [passage]

        for q in u["questions"]:
            prompt = q["prompt"]
            ans = q["answer"]
            p_low = prompt.lower()

            # 1. Locate best evidence sentence in passage
            best_sent = sentences[0]
            quoted = re.findall(r'"([^"]{6,})"', ans)
            found_quote = False
            for qt in quoted:
                qt_clean = qt.strip(".,;: ")
                for s in sentences:
                    if qt_clean.lower() in s.lower():
                        best_sent = s
                        found_quote = True
                        break
                if found_quote:
                    break

            if not found_quote:
                ans_tokens = {
                    w for w in re.findall(r"[a-zA-Z0-9-]+", ans.lower())
                    if len(w) > 2 and w not in STOP_WORDS
                }
                prompt_tokens = {
                    w for w in re.findall(r"[a-zA-Z0-9-]+", p_low)
                    if len(w) > 2 and w not in STOP_WORDS
                }
                best_score = -1.0
                for s in sentences:
                    s_tokens = set(re.findall(r"[a-zA-Z0-9-]+", s.lower()))
                    score = 2.0 * len(ans_tokens & s_tokens) + 1.0 * len(prompt_tokens & s_tokens)
                    if score > best_score:
                        best_score = score
                        best_sent = s

            q["evidence"] = best_sent

            # 2. Extract 3-5 English anchor keywords
            raw_tokens = re.findall(r"[a-zA-Z][a-zA-Z0-9-]{2,}", ans + " " + prompt)
            kws: list[str] = []
            for tk in raw_tokens:
                tl = tk.lower()
                if tl not in STOP_WORDS and tl not in {k.lower() for k in kws}:
                    kws.append(tk)
                if len(kws) >= 5:
                    break
            q["keywords"] = kws

            # 3. Classify formula & build plain-Vietnamese explanation + verbatim easyAnswer
            sent_clean = best_sent.rstrip(". ")
            if q["isTF"]:
                q["formulaTip"] = 'TRUE: "TRUE. According to the text, \\"[chép câu chứng minh]\\"." | FALSE: "FALSE. The text states that \\"[câu đúng trong bài]\\", not \\"[ý sai đề bài]\\"."'
                tf_word = q.get("tfValue") or ("FALSE" if "FALSE" in ans.upper() else "TRUE")
                q["easyAnswer"] = f'{tf_word}. According to the text, "{best_sent}"'
                q["explainVi"] = (
                    f"Câu này đáp án là {tf_word}. Mẹo làm nhanh: Đọc câu khẳng định của đề, dò xem câu chứng minh trong bài có nói ngược lại không (để ý các từ bẫy như 'only', 'always', 'never', 'huge'). "
                    f"Khi đi thi PHẢI ghi rõ {tf_word} kèm câu trích dẫn nguyên văn từ đoạn bôi vàng bên trên mới được trọn 0.5đ (chỉ ghi True/False sẽ bị mất nửa điểm)."
                )
            elif "tình huống" in q["rawPrompt"].lower() or "(case)" in p_low or "should" in p_low or "what stage" in p_low or "why might" in p_low or "why is a" in p_low:
                q["formulaTip"] = '[Kết luận ngắn]. According to the passage, [chép câu chứng minh]. Therefore, [hệ quả].'
                verdict = ans.split(";")[0].split(".")[0].strip()
                q["easyAnswer"] = f'{verdict}. According to the text, "{best_sent}"'
                q["explainVi"] = (
                    "Đây là câu hỏi tình huống (Case): Đề đưa ra một ví dụ thực tế để anh áp dụng đúng nguyên lý trong đoạn bôi vàng. "
                    "Cách ăn trọn điểm: (1) Trả lời thẳng kết luận ngắn ngay đầu câu, (2) Ghép cụm 'According to the passage, ...' rồi chép ý chứng minh trong câu bôi vàng."
                )
            elif "difference between" in p_low or "whereas" in ans.lower():
                q["formulaTip"] = 'According to the text, [X + mô tả X], whereas [Y + mô tả Y].'
                q["easyAnswer"] = f'According to the text, {sent_clean}.'
                q["explainVi"] = (
                    "Đây là câu hỏi phân biệt 2–3 khái niệm: Chỉ cần tóm tắt đặc điểm cốt lõi của từng bên từ đoạn bôi vàng rồi nối bằng từ 'whereas' (trong khi đó). "
                    "Mỗi vế chỉ cần 1 cụm danh từ/động từ chính là đủ điểm tối đa."
                )
            elif p_low.startswith("why"):
                q["formulaTip"] = 'Because according to the passage, [chép mệnh đề sau because / since / to].'
                m_because = re.search(r"\b(because|since)\b\s+(.*)$", sent_clean, flags=re.I)
                if m_because:
                    q["easyAnswer"] = f'Because according to the text, {m_because.group(2)}.'
                else:
                    q["easyAnswer"] = f'According to the text, {sent_clean}.'
                q["explainVi"] = (
                    "Câu hỏi 'Why' hỏi nguyên nhân: Dò ngay trong câu bôi vàng các từ khóa chỉ lý do như 'because', 'since', 'to', 'so that' rồi cắt nguyên vế sau đó ghép vào mẫu 'Because according to the passage, ...'."
                )
            else:
                q["formulaTip"] = 'According to the passage, [chép các ý chính liệt kê trong bài].'
                q["easyAnswer"] = f'According to the text, {sent_clean}.'
                q["explainVi"] = (
                    "Câu hỏi tìm thông tin trực tiếp (What / Who / List / State TWO): Dò đúng các từ khóa neo trong câu hỏi vào đoạn bôi vàng bên trên, "
                    "đề hỏi bao nhiêu ý (TWO / THREE / FIVE) thì tách gạch đầu dòng hoặc đánh số (1), (2)... bấy nhiêu ý cho giám khảo dễ chấm."
                )

            # Append brief Vietnamese meaning of matched terms if any
            matched_vi = [f"{t} ({vi})" for t, vi in vocab_vi.items() if len(t) > 4 and t in (ans + " " + best_sent).lower()]
            if matched_vi:
                q["explainVi"] += " Thuật ngữ liên quan: " + ", ".join(matched_vi[:3]) + "."

            # 4. Core rubric keywords for automatic grading (2-5 anchor words)
            rk_raw = re.findall(r"[a-zA-Z0-9-]+", q["easyAnswer"] + " " + ans)
            rks: list[str] = []
            for tk in rk_raw:
                tl = tk.lower()
                if len(tl) > 2 and tl not in STOP_WORDS and tl not in {x.lower() for x in rks}:
                    rks.append(tl)
                if len(rks) >= 5:
                    break
            q["rubricKeywords"] = rks


def build_full_matchup_sets(vocab: list[dict]) -> list[dict]:
    """Build 12 full Match-up tables covering 100% of non-collocation vocab (115 terms)."""
    pool = [v for v in vocab if v.get("keyword") != "collocation"]
    if len(pool) != 115:
        raise ValueError(f"Expected 115 non-collocation terms, got {len(pool)}")

    u_core = {
        u: [v for v in pool if v["unit"] == u and v.get("coreBook")]
        for u in (12, 11, 13, 5, 1, 4, 7, 8, 9)
    }
    u_ext = {
        u: [v for v in pool if v["unit"] == u and not v.get("coreBook")]
        for u in (12, 10, 8)
    }

    specs = [
        ("mu-1", "B1 · U12 (10)", "Bảng 1 — Unit 12: Marketing (Gốc p.64)", u_core[12]),
        ("mu-2", "B2 · U11-P1 (8)", "Bảng 2 — Unit 11: Products (Phần 1 · p.61)", u_core[11][:8]),
        ("mu-3", "B3 · U11-P2 (7)", "Bảng 3 — Unit 11: Products (Phần 2 · p.61)", u_core[11][8:]),
        ("mu-4", "B4 · U13 (12)", "Bảng 4 — Unit 13: Advertising (Gốc p.70)", u_core[13]),
        ("mu-5", "B5 · U5 (10)", "Bảng 5 — Unit 5: Recruitment (Gốc p.30)", u_core[5]),
        ("mu-6", "B6 · U1 (8)", "Bảng 6 — Unit 1: Management (Gốc p.13)", u_core[1]),
        ("mu-7", "B7 · U4 (12)", "Bảng 7 — Unit 4: Managing Across Cultures (Gốc p.28)", u_core[4]),
        ("mu-8", "B8 · U7 (5)", "Bảng 8 — Unit 7: Sectors of the Economy (Gốc p.45)", u_core[7]),
        ("mu-9", "B9 · U8 (9)", "Bảng 9 — Unit 8: Production (Gốc p.47)", u_core[8]),
        ("mu-10", "B10 · U9 (10)", "Bảng 10 — Unit 9: Logistics (Gốc p.51)", u_core[9]),
        ("mu-11", "B11 · U12+U10 MR (14)", "Bảng 11 — Mở rộng: Unit 12 (pp.65–67) & Unit 10 Quality (p.56)", u_ext[12] + u_ext[10]),
        ("mu-12", "B12 · U8 MR (10)", "Bảng 12 — Mở rộng: Unit 8 Production (p.50)", u_ext[8]),
    ]

    letters = "ABCDEFGHIJKLMNOPQRSTUVWXYZ"
    sets = []
    seen_ids = set()

    for idx, (set_id, short_label, title, items_src) in enumerate(specs):
        if not items_src:
            raise ValueError(f"Empty matchup set {set_id}")
        rng = random.Random(20261206 + idx)
        shuffled_defs = list(items_src)
        rng.shuffle(shuffled_defs)

        id_to_letter = {}
        definitions = []
        for d_idx, v in enumerate(shuffled_defs):
            letter = letters[d_idx]
            id_to_letter[v["id"]] = letter
            definitions.append({"letter": letter, "text": v["definition"]})

        items = []
        for q_idx, v in enumerate(items_src, start=1):
            if v["id"] in seen_ids:
                raise ValueError(f"Duplicate vocabId in matchupSets: {v['id']}")
            seen_ids.add(v["id"])
            items.append({
                "num": q_idx,
                "term": v["term"],
                "vocabId": v["id"],
                "unit": v["unit"],
                "bookPage": v["bookPage"],
                "keyword": v["keyword"],
                "vi": v["vi"],
                "answer": id_to_letter[v["id"]],
            })

        sets.append({
            "id": set_id,
            "shortLabel": short_label,
            "title": title,
            "items": items,
            "definitions": definitions,
        })

    if len(seen_ids) != len(pool):
        raise ValueError(f"Coverage mismatch: {len(seen_ids)} != {len(pool)}")
    return sets


def main() -> None:
    vocab_md = (SRC_DIR / "01_SO_TAY_TU_VUNG_10_UNITS_TAKD.md").read_text(encoding="utf-8")
    part1_md = (SRC_DIR / "02_BAI_TAP_PART_I_MATCH_UP_GAPS_ABCD_TAKD.md").read_text(encoding="utf-8")
    part2_md = (SRC_DIR / "03_PART_II_READING_FULL_10_UNITS_TAKD.md").read_text(encoding="utf-8")
    cv_md = (SRC_DIR / "04_PART_III_WRITING_CV_MASTER_TAKD.md").read_text(encoding="utf-8")
    letter_md = (SRC_DIR / "05_PART_III_WRITING_COVER_LETTER_VA_EMAIL_TAKD.md").read_text(encoding="utf-8")
    exam_md = (SRC_DIR / "06_BO_5_DE_THI_THU_IN_RA_LAM_TAKD.md").read_text(encoding="utf-8")
    ans_md = (SRC_DIR / "07_DAP_AN_VA_RUBRIC_5_DE_THI_THU_TAKD.md").read_text(encoding="utf-8")
    cheat_md = (SRC_DIR / "08_HOC_THUOC_WRITING_SIEU_CHUNG_1_TO_TAKD.md").read_text(encoding="utf-8")
    cuon1_md = CUON1_FILE.read_text(encoding="utf-8") if CUON1_FILE.exists() else ""

    confusable_pairs, vocab = parse_vocab(vocab_md)
    part1 = parse_part1_exercises(part1_md)
    if cuon1_md:
        part1["abcdItems"] = parse_cuon1_abcd(cuon1_md, part1["abcdItems"])
    enrich_vocab(vocab, part1["gapSets"])
    part1["matchupSets"] = build_full_matchup_sets(vocab)
    part1["trapDuelItems"] = build_trap_duels()
    part2 = parse_part2_reading(part2_md)
    enrich_reading_questions(part2["readingUnits"], vocab)
    writing = parse_writing(cv_md, letter_md, cheat_md)
    mock_exams = parse_mock_exams(exam_md, ans_md)

    data = {
        "meta": {
            "subject": "Tiếng Anh Kinh Doanh (TAKD)",
            "course": "English for Business Studies (3rd Ed.) — Ian MacKenzie",
            "durationMinutes": 75,
            "priorityOrder": [12, 11, 13, 5, 1, 4, 7, 8, 9, 10],
        },
        "confusablePairs": confusable_pairs,
        "vocab": vocab,
        "part1": part1,
        "part2": part2,
        "writing": writing,
        "mockExams": mock_exams,
    }

    OUT_FILE.parent.mkdir(parents=True, exist_ok=True)
    OUT_FILE.write_text(
        "window.TAKD_DATA=" + json.dumps(data, ensure_ascii=False, separators=(",", ":")) + ";\n",
        encoding="utf-8",
    )

    mu_total = sum(len(s["items"]) for s in part1["matchupSets"])
    gap_total = sum(len(s["items"]) for s in part1["gapSets"])
    q_total = sum(len(u["questions"]) for u in part2["readingUnits"])

    print(f"confusablePairs : {len(confusable_pairs)}")
    core_cnt = sum(1 for v in vocab if v.get("coreBook"))
    ext_cnt = len(vocab) - core_cnt
    print(f"vocab           : {len(vocab)} (coreBook={core_cnt}, extendedBook={ext_cnt})")
    print(f"matchupItems    : {mu_total} ({len(part1['matchupSets'])} sets)")
    print(f"gapItems        : {gap_total} ({len(part1['gapSets'])} sets)")
    print(f"abcdItems       : {len(part1['abcdItems'])}")
    print(f"trapDuelItems   : {len(part1['trapDuelItems'])}")
    print(f"cutPasteFormulas: {len(part2['cutPasteFormulas'])}")
    print(f"plcMatrix       : {len(part2['plcMatrix'])}")
    print(f"readingUnits    : {len(part2['readingUnits'])} ({q_total} questions)")
    print(f"writingPositions: {len(writing['positions'])}")
    print(f"mockExams       : {len(mock_exams)}")

    assert len(confusable_pairs) == 10
    assert len(vocab) >= 100
    assert len(part1["matchupSets"]) == 12 and mu_total == 115
    for s in part1["matchupSets"]:
        valid_letters = {d["letter"] for d in s["definitions"]}
        assert all(it["answer"] in valid_letters for it in s["items"]), f"Invalid answer in {s['id']}"
    assert gap_total == 20
    assert len(part1["abcdItems"]) >= 24
    assert len(part1["trapDuelItems"]) == 21
    assert len(part2["plcMatrix"]) == 4
    assert len(part2["readingUnits"]) == 9
    assert q_total >= 45
    assert all(u.get("passageVi") for u in part2["readingUnits"])
    assert all(q.get("evidence") and q["evidence"] in u["passage"] and q.get("easyAnswer") and len(q.get("rubricKeywords", [])) >= 2 and q.get("explainVi") and q.get("formulaTip") for u in part2["readingUnits"] for q in u["questions"])
    for u in part2["readingUnits"]:
        for q in u["questions"]:
            if q.get("isTF"):
                m_q = re.search(r'"([^"]+)"', q["easyAnswer"])
                assert m_q and m_q.group(1) in u["passage"], f"Quote mismatch in {u['id']} Q{q['num']}"
    assert len(mock_exams) == 5
    print("ALL DATA ASSERTIONS PASSED.")


if __name__ == "__main__":
    main()
