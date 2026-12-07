(() => {
  "use strict";

  const D = window.TAKD_DATA;
  if (!D) {
    document.getElementById("app-main").innerHTML =
      '<div class="card alert alert-error">Không nạp được dữ liệu bài học. Vui lòng tải lại trang.</div>';
    return;
  }

  const STORAGE_KEY = "takd_public_v1";
  const DEFAULT_STATE = {
    tab: "dashboard",
    prefs: {
      theme: "milk-tea",
      font: "sans",
      layout: "medium",
      density: "normal",
      stickyHeader: true,
      fontSize: 16.5,
      warmth: 10,
    },
    vocabMastered: {},
    part1Stats: { attempts: 0, totalAnswered: 0, totalCorrect: 0, streak: 0, bestStreak: 0, history: [] },
    wrongBank: [],
    readingDone: {},
    mockHistory: [],
  };

  function loadState() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return structuredClone(DEFAULT_STATE);
      const parsed = JSON.parse(raw);
      return {
        ...structuredClone(DEFAULT_STATE),
        ...parsed,
        prefs: { ...DEFAULT_STATE.prefs, ...(parsed.prefs || {}) },
      };
    } catch {
      return structuredClone(DEFAULT_STATE);
    }
  }

  let state = loadState();
  function saveState() {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    updateGlobalProgress();
  }

  const ui = {
    vocabMode: "table", // table | flashcard | quiz
    vocabUnit: "all",
    vocabQuery: "",
    vocabOnlyUnmastered: false,
    fcIndex: 0,
    fcFlipped: false,
    quizItems: [],
    quizIndex: 0,
    quizSelected: null,
    quizScore: 0,
    part3Sub: "cv", // cv | cover | email | drill
    drillType: "cv",
    drillText: "",
    mixedTest: null,
    mixedMu: {},
    mixedAbcd: {},
    mixedSpell: {},
    mixedChecked: false,
    mixedTimerSec: 20 * 60,
    mixedTimerRunning: false,
    mixedInterval: null,
  };

  const esc = (s) =>
    String(s ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");

  function showToast(msg) {
    const el = document.getElementById("toast");
    el.textContent = msg;
    el.hidden = false;
    clearTimeout(showToast._t);
    showToast._t = setTimeout(() => {
      el.hidden = true;
    }, 2400);
  }

  function speakEn(text) {
    if (!("speechSynthesis" in window)) {
      showToast("Trình duyệt không hỗ trợ đọc giọng nói.");
      return;
    }
    window.speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(text);
    u.lang = "en-US";
    u.rate = 0.92;
    window.speechSynthesis.speak(u);
  }

  function addWrongItem(item) {
    if (!state.wrongBank.some((x) => x.id === item.id)) {
      state.wrongBank.push(item);
      saveState();
    }
  }

  function removeWrongItem(id) {
    state.wrongBank = state.wrongBank.filter((x) => x.id !== id);
    saveState();
  }

  function shuffle(arr) {
    const a = [...arr];
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
  }

  const LAYOUT_LABELS = { compact: "Nhỏ", medium: "Vừa", wide: "Lớn", full: "Toàn màn" };

  function applyPrefs() {
    const { theme, font, layout = "medium", density = "normal", stickyHeader = true, fontSize, warmth } = state.prefs;
    document.documentElement.setAttribute("data-theme", theme);
    document.documentElement.setAttribute("data-font", font);
    document.documentElement.setAttribute("data-layout", layout);
    document.documentElement.setAttribute("data-density", density);
    document.documentElement.setAttribute("data-sticky-header", stickyHeader ? "on" : "off");
    document.documentElement.style.setProperty("--base-size", `${fontSize}px`);

    const stickyBtn = document.getElementById("btn-sticky-toggle");
    if (stickyBtn) {
      stickyBtn.classList.toggle("active", !!stickyHeader);
      stickyBtn.textContent = stickyHeader ? "Đang ghim menu" : "Ghim menu";
      stickyBtn.title = stickyHeader
        ? "Đang ghim thanh menu (bấm để thả trôi khi cuộn)"
        : "Đang thả trôi thanh menu (bấm để ghim lại)";
    }
    const veil = document.getElementById("warmth-veil");
    veil.style.background = `rgba(228, 162, 68, ${(warmth / 100) * 0.45})`;

    const chillBtn = document.getElementById("btn-chill-toggle");
    if (chillBtn) {
      chillBtn.classList.toggle("active", density === "chill");
      chillBtn.textContent = density === "chill" ? "Đang bật gọn" : "Chế độ gọn";
    }

    document.getElementById("font-size-val").textContent = `${fontSize}px`;
    document.getElementById("range-font-size").value = fontSize;
    document.getElementById("warmth-val").textContent = `${warmth}%`;
    document.getElementById("range-warmth").value = warmth;

    document.querySelectorAll("#theme-grid .theme-chip").forEach((b) => {
      b.classList.toggle("active", b.dataset.themeVal === theme);
    });
    document.querySelectorAll("#font-seg .seg-btn").forEach((b) => {
      b.classList.toggle("active", b.dataset.fontVal === font);
    });
    document.querySelectorAll("#layout-seg .seg-btn").forEach((b) => {
      b.classList.toggle("active", b.dataset.layoutVal === layout);
    });
  }

  function updateGlobalProgress() {
    const totalVocab = D.vocab.length || 1;
    const mastered = Object.keys(state.vocabMastered).filter((k) => state.vocabMastered[k]).length;
    const totalRead = D.part2.readingUnits.reduce((acc, u) => acc + u.questions.length, 0) || 1;
    const doneRead = Object.keys(state.readingDone).filter((k) => state.readingDone[k]).length;
    const mockBest = state.mockHistory.length
      ? Math.max(...state.mockHistory.map((m) => m.total))
      : 0;

    const pct = Math.min(
      100,
      Math.round(((mastered / totalVocab) * 45 + (doneRead / totalRead) * 35 + (mockBest / 10) * 20))
    );
    document.getElementById("progress-pill-text").textContent = `${pct}% hoàn thành`;
  }

  function switchTab(tab) {
    state.tab = tab;
    saveState();
    document.querySelectorAll("#main-tabs .nav-tab").forEach((b) => {
      b.classList.toggle("active", b.dataset.tab === tab);
    });
    render();
  }

  // =========================================================================
  // 1. DASHBOARD
  // =========================================================================
  function renderDashboard() {
    const mastered = Object.keys(state.vocabMastered).filter((k) => state.vocabMastered[k]).length;
    const totalRead = D.part2.readingUnits.reduce((acc, u) => acc + u.questions.length, 0);
    const doneRead = Object.keys(state.readingDone).filter((k) => state.readingDone[k]).length;
    const bestMock = state.mockHistory.length
      ? Math.max(...state.mockHistory.map((m) => m.total)).toFixed(2)
      : "—";

    const syllabusGroups = [
      { title: "Quản trị & Nhân sự", units: "Unit 1, 4, 5 · Management, Cultures, Recruitment" },
      { title: "Sản xuất & Vận hành", units: "Unit 7, 8, 9, 10 · Sectors, Production, Logistics, Quality" },
      { title: "Sản phẩm & Marketing", units: "Unit 11, 12, 13 · Products, Marketing, Advertising" },
    ];

    return `
      <div class="section-header">
        <div>
          <h1 class="section-title">Tự Học Tiếng Anh Kinh Doanh</h1>
        </div>
        <button type="button" class="btn btn-primary" data-go="mock">Làm bài Tổng Ôn 20 câu →</button>
      </div>

      <div class="grid-4" style="margin-bottom:16px;">
        <div class="stat-card">
          <div class="stat-label">Từ vựng đã thuộc</div>
          <div class="stat-value">${mastered} / ${D.vocab.length}</div>
          <div class="stat-hint">${D.meta.units.length} chủ đề</div>
        </div>
        <div class="stat-card">
          <div class="stat-label">Đọc hiểu đã làm</div>
          <div class="stat-value">${doneRead} / ${totalRead}</div>
          <div class="stat-hint">${D.part2.readingUnits.length} bài đọc chuyên ngành</div>
        </div>
        <div class="stat-card">
          <div class="stat-label">Điểm Tổng Ôn cao nhất</div>
          <div class="stat-value">${bestMock}${bestMock !== "—" ? "đ" : ""}</div>
          <div class="stat-hint">${state.mockHistory.length} lượt đã lưu</div>
        </div>
        <div class="stat-card">
          <div class="stat-label">Câu cần ôn lại</div>
          <div class="stat-value">${state.wrongBank.length}</div>
          <div class="stat-hint"><button type="button" class="btn btn-sm" id="btn-go-wrong">Mở danh sách</button></div>
        </div>
      </div>

      <div class="grid-2">
        <div class="card">
          <h2 style="margin-top:0;font-size:1.1rem;">Các phân hệ tự học</h2>
          <div class="table-wrap">
            <table>
              <thead><tr><th>Phân hệ</th><th>Nội dung luyện tập</th></tr></thead>
              <tbody>
                <tr>
                  <td><strong>Từ vựng</strong></td>
                  <td>Tra cứu ${D.vocab.length} thuật ngữ Anh–Việt, Flashcard lật thẻ, Trắc nghiệm định nghĩa &amp; phát âm.</td>
                </tr>
                <tr>
                  <td><strong>Luyện Thuật Ngữ</strong></td>
                  <td>12 bảng Match-up (120 từ), 6 bài Fill in Gaps (60 câu), 120 câu ABCD &amp; Gõ chính tả.</td>
                </tr>
                <tr>
                  <td><strong>Đọc Hiểu</strong></td>
                  <td>${D.part2.readingUnits.length} bài đọc chuyên ngành kèm câu hỏi tự luận.</td>
                </tr>
                <tr>
                  <td><strong>Kỹ Năng Viết</strong></td>
                  <td>Hướng dẫn cấu trúc chuẩn CV, Cover Letter, 6 dạng Business Email &amp; khung tự luyện viết.</td>
                </tr>
              </tbody>
            </table>
          </div>
          <div style="margin-top:12px;display:flex;gap:8px;flex-wrap:wrap;">
            <button type="button" class="btn btn-sm" data-go="vocab">Học Từ vựng</button>
            <button type="button" class="btn btn-sm" data-go="part1">Luyện Thuật Ngữ</button>
            <button type="button" class="btn btn-sm" data-go="part2">Đọc Hiểu</button>
            <button type="button" class="btn btn-sm" data-go="part3">Kỹ Năng Viết</button>
          </div>
        </div>

        <div class="card">
          <h2 style="margin-top:0;font-size:1.1rem;">Các chủ đề chính</h2>
          ${syllabusGroups
            .map(
              (g) => `
                <div class="alert" style="margin-bottom:10px;">
                  <strong>${esc(g.title)}:</strong><br/>
                  <span>${esc(g.units)}</span>
                </div>
              `
            )
            .join("")}
        </div>
      </div>
    `;
  }

  // =========================================================================
  // 2. VOCABULARY & FLASHCARD
  // =========================================================================
  function getFilteredVocab() {
    return D.vocab.filter((v) => {
      if (ui.vocabUnit !== "all" && String(v.unit) !== ui.vocabUnit) return false;
      if (ui.vocabOnlyUnmastered && state.vocabMastered[v.id]) return false;
      if (ui.vocabQuery) {
        const q = ui.vocabQuery.toLowerCase();
        return (
          v.term.toLowerCase().includes(q) ||
          v.vi.toLowerCase().includes(q) ||
          v.definition.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }

  function startVocabQuiz() {
    const chosen = shuffle(D.vocab).slice(0, 10);
    ui.quizItems = chosen.map((target) => {
      const distractors = shuffle(D.vocab.filter((x) => x.id !== target.id)).slice(0, 3);
      const options = shuffle([target, ...distractors]);
      return { target, options };
    });
    ui.quizIndex = 0;
    ui.quizSelected = null;
    ui.quizScore = 0;
  }

  function renderVocab() {
    const list = getFilteredVocab();
    const units = D.meta.units || [];

    let bodyHtml = "";
    if (ui.vocabMode === "table") {
      bodyHtml = `
        <div class="table-wrap">
          <table>
            <thead>
              <tr>
                <th style="width:20%;">Thuật ngữ</th>
                <th style="width:20%;">Nghĩa tiếng Việt</th>
                <th>Định nghĩa tiếng Anh</th>
                <th style="width:110px;">Thao tác</th>
              </tr>
            </thead>
            <tbody>
              ${list
                .map((v) => {
                  const done = !!state.vocabMastered[v.id];
                  return `
                    <tr>
                      <td>
                        <strong>${esc(v.term)}</strong><br/>
                        <span class="badge">Unit ${v.unit}</span>
                      </td>
                      <td>${esc(v.vi)}</td>
                      <td>${esc(v.definition)}</td>
                      <td>
                        <div style="display:flex;flex-direction:column;gap:5px;">
                          <button type="button" class="btn btn-sm" data-speak="${esc(v.term)}">🔊 Nghe</button>
                          <button type="button" class="btn btn-sm ${done ? "btn-done" : ""}" data-toggle-vocab="${esc(v.id)}">
                            ${done ? "✓ Đã thuộc" : "Đánh dấu"}
                          </button>
                        </div>
                      </td>
                    </tr>
                  `;
                })
                .join("")}
            </tbody>
          </table>
        </div>
      `;
    } else if (ui.vocabMode === "flashcard") {
      if (!list.length) {
        bodyHtml = `<div class="card alert">Không có từ vựng nào khớp bộ lọc hiện tại.</div>`;
      } else {
        if (ui.fcIndex >= list.length) ui.fcIndex = 0;
        const cur = list[ui.fcIndex];
        const done = !!state.vocabMastered[cur.id];
        bodyHtml = `
          <div class="flashcard-wrap">
            <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:10px;">
              <span class="badge">Thẻ ${ui.fcIndex + 1} / ${list.length} · Unit ${cur.unit}</span>
              <span style="font-size:0.82rem;color:var(--ink-secondary);">Bấm vào thẻ hoặc nhấn <code>Space</code> để lật</span>
            </div>
            <div class="flashcard" id="flashcard-box">
              ${
                !ui.fcFlipped
                  ? `
                    <div class="badge">Mặt trước — Thuật ngữ</div>
                    <div class="flashcard-term">${esc(cur.term)}</div>
                    <button type="button" class="btn btn-sm" data-speak="${esc(cur.term)}">🔊 Phát âm tiếng Anh</button>
                  `
                  : `
                    <div class="badge badge-done">Mặt sau — Nghĩa &amp; Định nghĩa</div>
                    <div class="flashcard-vi">${esc(cur.vi)}</div>
                    <div class="flashcard-def">${esc(cur.definition)}</div>
                  `
              }
            </div>
            <div style="display:flex;justify-content:space-between;gap:10px;margin-top:14px;flex-wrap:wrap;">
              <button type="button" class="btn" id="fc-prev">← Trước</button>
              <button type="button" class="btn ${done ? "btn-done" : "btn-primary"}" data-toggle-vocab="${esc(cur.id)}">
                ${done ? "✓ Đã thuộc từ này" : "Đánh dấu đã thuộc"}
              </button>
              <button type="button" class="btn" id="fc-next">Tiếp →</button>
            </div>
          </div>
        `;
      }
    } else if (ui.vocabMode === "quiz") {
      if (!ui.quizItems.length) startVocabQuiz();
      if (ui.quizIndex >= ui.quizItems.length) {
        bodyHtml = `
          <div class="card" style="text-align:center;">
            <h3 style="margin-top:0;">Hoàn thành lượt trắc nghiệm từ vựng!</h3>
            <p style="font-size:1.3rem;font-weight:700;color:var(--accent);">${ui.quizScore} / ${ui.quizItems.length} câu đúng</p>
            <button type="button" class="btn btn-primary" id="btn-restart-vquiz">Làm bộ 10 câu mới</button>
          </div>
        `;
      } else {
        const q = ui.quizItems[ui.quizIndex];
        bodyHtml = `
          <div class="card" style="max-width:700px;margin:0 auto;">
            <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:10px;">
              <span class="badge">Câu ${ui.quizIndex + 1} / ${ui.quizItems.length} · Unit ${q.target.unit}</span>
              <span class="badge badge-done">Đúng: ${ui.quizScore}</span>
            </div>
            <p style="font-size:1.05rem;font-weight:600;color:var(--ink-heading);">${esc(q.target.definition)}</p>
            <div class="option-list">
              ${q.options
                .map((opt) => {
                  let cls = "option-btn";
                  if (ui.quizSelected) {
                    if (opt.id === q.target.id) cls += " correct";
                    else if (opt.id === ui.quizSelected) cls += " wrong";
                  }
                  return `<button type="button" class="${cls}" data-vquiz-pick="${esc(opt.id)}" ${ui.quizSelected ? "disabled" : ""}><strong>${esc(opt.term)}</strong> — ${esc(opt.vi)}</button>`;
                })
                .join("")}
            </div>
            ${
              ui.quizSelected
                ? `
                  <div class="alert ${ui.quizSelected === q.target.id ? "alert-done" : "alert-error"}" style="margin-top:12px;">
                    Đáp án: <strong>${esc(q.target.term)}</strong> (${esc(q.target.vi)})
                  </div>
                  <div style="margin-top:12px;text-align:right;">
                    <button type="button" class="btn btn-primary" id="btn-next-vquiz">Câu tiếp theo →</button>
                  </div>
                `
                : ""
            }
          </div>
        `;
      }
    }

    return `
      <div class="section-header">
        <div>
          <h1 class="section-title">Từ Vựng Tiếng Anh Kinh Doanh (${D.vocab.length} thuật ngữ)</h1>
        </div>
      </div>

      <div class="card">
        <div class="sub-tabs">
          <button type="button" class="sub-tab ${ui.vocabMode === "table" ? "active" : ""}" data-vmode="table">Bảng từ vựng</button>
          <button type="button" class="sub-tab ${ui.vocabMode === "flashcard" ? "active" : ""}" data-vmode="flashcard">Flashcard lật thẻ</button>
          <button type="button" class="sub-tab ${ui.vocabMode === "quiz" ? "active" : ""}" data-vmode="quiz">Trắc nghiệm định nghĩa</button>
        </div>

        ${
          ui.vocabMode !== "quiz"
            ? `
              <div style="display:flex;flex-wrap:wrap;gap:10px;margin-bottom:14px;align-items:center;">
                <select class="select" id="vocab-unit-filter" style="max-width:240px;">
                  <option value="all" ${ui.vocabUnit === "all" ? "selected" : ""}>Tất cả ${units.length} Units (${D.vocab.length})</option>
                  ${units
                    .map(
                      (u) => `<option value="${u}" ${ui.vocabUnit === String(u) ? "selected" : ""}>Unit ${u}</option>`
                    )
                    .join("")}
                </select>
                <input type="search" class="input" id="vocab-search" placeholder="Tìm thuật ngữ, nghĩa Việt hoặc định nghĩa..." value="${esc(ui.vocabQuery)}" style="max-width:320px;" />
                <label style="display:flex;align-items:center;gap:6px;font-size:0.86rem;cursor:pointer;">
                  <input type="checkbox" id="vocab-unmastered" ${ui.vocabOnlyUnmastered ? "checked" : ""} />
                  Chỉ hiện từ chưa thuộc
                </label>
              </div>
            `
            : ""
        }

        ${bodyHtml}
      </div>
    `;
  }

  // =========================================================================
  // 5. WRITING SKILLS GUIDE & PRACTICE
  // =========================================================================
  function evaluateWritingPractice(text, type) {
    const t = (text || "").trim();
    const low = t.toLowerCase();
    const words = t ? t.split(/\s+/).length : 0;
    const paragraphs = t ? t.split(/\n\s*\n/).filter((p) => p.trim()).length : 0;
    const notes = [];
    const passed = [];

    if (words >= 150) passed.push(`✓ Độ dài đạt yêu cầu tự luyện (${words} từ)`);
    else notes.push(`Nên viết đầy đủ hơn (hiện ${words} từ, khuyến nghị ≥ 150 từ).`);

    if (paragraphs >= 3) passed.push(`✓ Bố cục chia đoạn rõ ràng (${paragraphs} đoạn)`);
    else notes.push("Nên chia bố cục thành các đoạn/mục rõ ràng (≥ 3 phần).");

    if (type === "cv") {
      if (/\bintroduction\b/i.test(t)) notes.push("Lưu ý: Trong CV tiếng Anh không nên đặt tiêu đề 'Introduction'.");
      else passed.push("✓ Không dùng tiêu đề 'Introduction' trong CV");

      ["personal details", "objective", "education", "experience", "skill", "reference"].forEach((sec) => {
        if (low.includes(sec)) passed.push(`✓ Có mục liên quan tới "${sec}"`);
        else notes.push(`Kiểm tra lại mục "${sec}" trong dàn ý CV.`);
      });
    } else {
      const hasSirMadam = low.includes("dear sir or madam");
      const hasNamed = /dear\s+(mr\.|ms\.|mrs\.)/i.test(t);
      const hasFaithfully = low.includes("yours faithfully");
      const hasSincerely = low.includes("yours sincerely");
      if ((hasSirMadam && hasFaithfully) || (hasNamed && hasSincerely)) {
        passed.push("✓ Cặp chào–kết chuẩn văn phong Anh–Anh");
      } else {
        notes.push("Kiểm tra cặp chào–kết: Dear Sir or Madam ↔ Yours faithfully | Dear Mr./Ms. ↔ Yours sincerely.");
      }

      if (type === "cover_letter") {
        if (low.includes("re:") || low.includes("subject:")) passed.push("✓ Có dòng tiêu đề (Re:/Subject:)");
        else notes.push("Nên thêm dòng tiêu đề Re: Application for...");
        if (low.includes("interview")) passed.push("✓ Có câu đề nghị phỏng vấn");
        else notes.push("Nên bổ sung câu bày tỏ mong muốn phỏng vấn.");
      } else {
        if (low.includes("subject:")) passed.push("✓ Có dòng Subject: rõ ràng");
        else notes.push("Cần có dòng Subject: ở đầu email.");
        if (low.includes("i am writing to") || low.includes("we are writing to")) passed.push("✓ Có câu mở đầu nêu mục đích rõ ràng");
        else notes.push("Nên mở đầu trực tiếp bằng 'I am writing to...'");
      }
    }

    return { words, paragraphs, passed, notes };
  }

  function renderPart3() {
    const guides = D.writing.guides;
    let body = "";

    if (ui.part3Sub === "cv") {
      const g = guides.cv;
      body = `
        <h3 style="margin-top:0;">${esc(g.title)}</h3>
        <div class="alert" style="margin-bottom:14px;">${esc(g.overview)}</div>
        <div class="grid-2">
          ${g.sections
            .map(
              (s) => `
                <div class="q-block" style="margin-bottom:0;">
                  <strong>${esc(s.name)}</strong>
                  <div style="margin-top:6px;color:var(--ink-secondary);font-size:0.92rem;">${esc(s.desc)}</div>
                </div>
              `
            )
            .join("")}
        </div>
      `;
    } else if (ui.part3Sub === "cover") {
      const g = guides.cover;
      body = `
        <h3 style="margin-top:0;">${esc(g.title)}</h3>
        <div class="alert" style="margin-bottom:14px;">${esc(g.overview)}</div>
        ${g.sections
          .map(
            (s) => `
              <div class="q-block">
                <strong>${esc(s.name)}</strong>
                <div style="margin-top:6px;color:var(--ink-secondary);font-size:0.92rem;">${esc(s.desc)}</div>
              </div>
            `
          )
          .join("")}
      `;
    } else if (ui.part3Sub === "email") {
      const g = guides.email;
      body = `
        <h3 style="margin-top:0;">${esc(g.title)}</h3>
        <div class="alert" style="margin-bottom:14px;">${esc(g.overview)}</div>
        <div class="table-wrap">
          <table>
            <thead><tr><th>Dạng Email</th><th>Cấu trúc Subject</th><th>Mẫu câu mở đầu gợi ý</th></tr></thead>
            <tbody>
              ${g.emailTypes
                .map(
                  (e) => `
                    <tr>
                      <td><strong>${esc(e.label)}</strong></td>
                      <td><code>${esc(e.subject)}</code></td>
                      <td>${esc(e.phrase)}</td>
                    </tr>
                  `
                )
                .join("")}
            </tbody>
          </table>
        </div>
      `;
    } else {
      const res = ui.drillText.trim() ? evaluateWritingPractice(ui.drillText, ui.drillType) : null;
      body = `
        <div class="grid-2">
          <div>
            <div style="display:flex;gap:8px;align-items:center;margin-bottom:10px;">
              <strong>Dạng bài tự viết:</strong>
              <select class="select" id="drill-type" style="max-width:220px;">
                <option value="cv" ${ui.drillType === "cv" ? "selected" : ""}>Curriculum Vitae (CV)</option>
                <option value="cover_letter" ${ui.drillType === "cover_letter" ? "selected" : ""}>Cover Letter</option>
                <option value="email" ${ui.drillType === "email" ? "selected" : ""}>Business Email</option>
              </select>
            </div>
            <textarea class="textarea" id="drill-textarea" rows="16" placeholder="Tự soạn bài viết bằng tiếng Anh theo dàn ý hướng dẫn...">${esc(ui.drillText)}</textarea>
          </div>
          <div>
            <h3 style="margin-top:0;">Kiểm tra cấu trúc &amp; văn phong</h3>
            ${
              !res
                ? `<div class="alert">Gõ bài viết bên trái để kiểm tra số từ, bố cục đoạn và quy tắc chào–kết chuẩn Anh–Anh.</div>`
                : `
                  <div class="stat-card" style="margin-bottom:12px;">
                    <div class="stat-label">Thống kê bài viết</div>
                    <div class="stat-value">${res.words} từ · ${res.paragraphs} đoạn</div>
                  </div>
                  ${res.notes.length ? `<div class="alert alert-warn" style="margin-bottom:10px;">${res.notes.map((x) => `<div>• ${esc(x)}</div>`).join("")}</div>` : ""}
                  ${res.passed.length ? `<div class="alert alert-done">${res.passed.map((x) => `<div>${esc(x)}</div>`).join("")}</div>` : ""}
                `
            }
          </div>
        </div>
      `;
    }

    return `
      <div class="section-header">
        <div>
          <h1 class="section-title">Kỹ Năng Viết Tiếng Anh Kinh Doanh</h1>
        </div>
      </div>

      <div class="card">
        <div class="sub-tabs">
          <button type="button" class="sub-tab ${ui.part3Sub === "cv" ? "active" : ""}" data-p3sub="cv">Hướng dẫn CV</button>
          <button type="button" class="sub-tab ${ui.part3Sub === "cover" ? "active" : ""}" data-p3sub="cover">Hướng dẫn Cover Letter</button>
          <button type="button" class="sub-tab ${ui.part3Sub === "email" ? "active" : ""}" data-p3sub="email">Business Email (6 dạng)</button>
          <button type="button" class="sub-tab ${ui.part3Sub === "drill" ? "active" : ""}" data-p3sub="drill">Tự luyện viết</button>
        </div>
        ${body}
      </div>
    `;
  }

  // =========================================================================
  // 6. TỔNG ÔN 20 CÂU (20 PHÚT)
  // =========================================================================
  function formatClock(sec) {
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
  }

  function generateMixedTest() {
    const letters = ["A", "B", "C", "D", "E", "F", "G", "H", "I", "J"];
    const muVocab = shuffle(D.vocab).slice(0, 10);
    const muDefs = shuffle(muVocab);
    const letterById = {};
    muDefs.forEach((v, i) => {
      letterById[v.id] = letters[i];
    });

    const abcd = shuffle(D.part1.abcdItems).slice(0, 7);
    const spell = shuffle(D.vocab.filter((v) => !muVocab.some((m) => m.id === v.id))).slice(0, 3);

    ui.mixedTest = {
      matchup: {
        items: muVocab.map((v, i) => ({ num: i + 1, term: v.term, answer: letterById[v.id] })),
        definitions: muDefs.map((v, i) => ({ letter: letters[i], text: v.definition })),
      },
      abcd,
      spell,
    };
    ui.mixedMu = {};
    ui.mixedAbcd = {};
    ui.mixedSpell = {};
    ui.mixedChecked = false;
    ui.mixedTimerSec = 20 * 60;
    clearInterval(ui.mixedInterval);
    ui.mixedTimerRunning = false;
  }

  function renderMock() {
    if (!ui.mixedTest) generateMixedTest();
    const t = ui.mixedTest;
    const letters = t.matchup.definitions.map((d) => d.letter);

    let correctCount = 0;
    if (ui.mixedChecked) {
      t.matchup.items.forEach((it) => {
        if (ui.mixedMu[it.num] === it.answer) correctCount++;
      });
      t.abcd.forEach((it) => {
        if (ui.mixedAbcd[it.id] === it.answer) correctCount++;
      });
      t.spell.forEach((it) => {
        if ((ui.mixedSpell[it.id] || "").trim().toLowerCase() === it.term.toLowerCase()) correctCount++;
      });
    }
    const score10 = Math.round((correctCount / 20) * 10 * 100) / 100;

    return `
      <div class="section-header">
        <div>
          <h1 class="section-title">Tổng Ôn Ngẫu Nhiên 20 Câu (20 phút)</h1>
        </div>
        <button type="button" class="btn btn-primary" id="btn-mixed-new">↻ Tạo đề mới</button>
      </div>

      <div class="exam-timer-bar">
        <div><strong>Bài kiểm tra tổng hợp</strong> · 10 nối từ + 7 trắc nghiệm + 3 gõ thuật ngữ</div>
        <div style="display:flex;align-items:center;gap:10px;">
          <span class="timer-clock" id="mock-clock">${formatClock(ui.mixedTimerSec)}</span>
          <button type="button" class="btn btn-sm btn-primary" id="btn-timer-toggle">${ui.mixedTimerRunning ? "Tạm dừng" : "Bắt đầu bấm giờ"}</button>
          <button type="button" class="btn btn-sm" id="btn-timer-reset">Đặt lại 20:00</button>
        </div>
      </div>

      <div class="card">
        <h2 style="margin-top:0;font-size:1.1rem;">Phần 1: Nối thuật ngữ với định nghĩa (10 câu)</h2>
        <div class="table-wrap" style="margin-bottom:18px;">
          <table>
            <thead><tr><th>Thuật ngữ</th><th style="width:100px;">Chọn</th><th>Định nghĩa</th></tr></thead>
            <tbody>
              ${t.matchup.items
                .map((it, idx) => {
                  const def = t.matchup.definitions[idx];
                  const val = ui.mixedMu[it.num] || "";
                  const ok = ui.mixedChecked && val === it.answer;
                  const bad = ui.mixedChecked && val !== it.answer;
                  return `
                    <tr>
                      <td><strong>${it.num}. ${esc(it.term)}</strong></td>
                      <td>
                        <select class="select" data-mx-mu="${it.num}" ${ui.mixedChecked ? "disabled" : ""}>
                          <option value="">--</option>
                          ${letters.map((l) => `<option value="${l}" ${val === l ? "selected" : ""}>${l}</option>`).join("")}
                        </select>
                        ${ok ? '<span class="badge badge-done">Đúng</span>' : ""}
                        ${bad ? `<span class="badge badge-error">${it.answer}</span>` : ""}
                      </td>
                      <td><strong>${esc(def.letter)}.</strong> ${esc(def.text)}</td>
                    </tr>
                  `;
                })
                .join("")}
            </tbody>
          </table>
        </div>

        <h2 style="font-size:1.1rem;">Phần 2: Trắc nghiệm ABCD (7 câu)</h2>
        ${t.abcd
          .map((it, idx) => {
            const picked = ui.mixedAbcd[it.id];
            return `
              <div class="q-block">
                <div style="margin-bottom:8px;"><strong>Câu ${11 + idx}:</strong> ${esc(it.question)}</div>
                <div class="option-list" style="grid-template-columns:repeat(2,minmax(0,1fr));">
                  ${Object.entries(it.options)
                    .map(([k, txt]) => {
                      let cls = "option-btn";
                      if (ui.mixedChecked) {
                        if (k === it.answer) cls += " correct";
                        else if (k === picked) cls += " wrong";
                      } else if (picked === k) {
                        cls += " selected";
                      }
                      return `<button type="button" class="${cls}" data-mx-abcd="${esc(it.id)}" data-mx-opt="${k}" ${ui.mixedChecked ? "disabled" : ""}><strong>${k}.</strong> ${esc(txt)}</button>`;
                    })
                    .join("")}
                </div>
              </div>
            `;
          })
          .join("")}

        <h2 style="font-size:1.1rem;">Phần 3: Gõ thuật ngữ từ định nghĩa (3 câu)</h2>
        ${t.spell
          .map((it, idx) => {
            const val = ui.mixedSpell[it.id] || "";
            const ok = ui.mixedChecked && val.trim().toLowerCase() === it.term.toLowerCase();
            const bad = ui.mixedChecked && !ok;
            return `
              <div class="q-block">
                <div style="margin-bottom:6px;"><strong>Câu ${18 + idx}:</strong> ${esc(it.definition)}</div>
                <div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap;">
                  <input type="text" class="input" style="max-width:280px;" data-mx-spell="${esc(it.id)}" value="${esc(val)}" placeholder="Gõ thuật ngữ tiếng Anh..." ${ui.mixedChecked ? "disabled" : ""} />
                  ${ok ? '<span class="badge badge-done">✓ Đúng</span>' : ""}
                  ${bad ? `<span class="badge badge-error">Đáp án: ${esc(it.term)}</span>` : ""}
                </div>
              </div>
            `;
          })
          .join("")}

        <div style="display:flex;gap:12px;align-items:center;flex-wrap:wrap;margin-top:12px;">
          <button type="button" class="btn btn-primary" id="btn-mixed-submit" ${ui.mixedChecked ? "disabled" : ""}>Nộp bài &amp; Chấm điểm</button>
          ${ui.mixedChecked ? `<span class="badge badge-done" style="font-size:1rem;">Kết quả: ${correctCount}/20 câu · ${score10.toFixed(2)} / 10.0đ</span>` : ""}
        </div>
      </div>
    `;
  }

  const part1Master = window.Part1Master.create(
    D,
    () => state,
    saveState,
    { esc, shuffle, speakEn, addWrongItem, removeWrongItem, showToast }
  );

  const part2Master = window.Part2Master.create(
    D,
    () => state,
    saveState,
    { esc, shuffle, showToast }
  );

  function render() {
    const main = document.getElementById("app-main");
    if (state.tab === "dashboard") main.innerHTML = renderDashboard();
    else if (state.tab === "vocab") main.innerHTML = renderVocab();
    else if (state.tab === "part1") main.innerHTML = part1Master.render();
    else if (state.tab === "part2") main.innerHTML = part2Master.render();
    else if (state.tab === "part3") main.innerHTML = renderPart3();
    else if (state.tab === "mock") main.innerHTML = renderMock();
  }

  document.addEventListener("click", (e) => {
    const t = e.target.closest("button, .flashcard");
    if (!t) return;

    if (t.matches("[data-tab]")) {
      switchTab(t.dataset.tab);
      return;
    }
    if (t.matches("[data-go]")) {
      switchTab(t.dataset.go);
      return;
    }
    if (t.id === "btn-go-wrong") {
      part1Master.openWrongTab();
      switchTab("part1");
      return;
    }

    if (state.tab === "part1" && part1Master.handleClick(t, render)) return;
    if (state.tab === "part2" && part2Master.handleClick(t, render)) return;

    if (t.id === "btn-appearance") {
      const pop = document.getElementById("appearance-popover");
      const open = pop.hidden;
      pop.hidden = !open;
      t.setAttribute("aria-expanded", String(open));
      return;
    }
    if (t.matches("[data-theme-val]")) {
      state.prefs.theme = t.dataset.themeVal;
      applyPrefs();
      saveState();
      return;
    }
    if (t.matches("[data-font-val]")) {
      state.prefs.font = t.dataset.fontVal;
      applyPrefs();
      saveState();
      return;
    }
    if (t.matches("[data-layout-val]")) {
      state.prefs.layout = t.dataset.layoutVal;
      applyPrefs();
      saveState();
      return;
    }
    if (t.id === "btn-sticky-toggle") {
      state.prefs.stickyHeader = state.prefs.stickyHeader === false;
      applyPrefs();
      saveState();
      showToast(state.prefs.stickyHeader ? "Đã ghim thanh menu" : "Đã thả trôi thanh menu");
      return;
    }
    if (t.id === "btn-chill-toggle") {
      state.prefs.density = state.prefs.density === "chill" ? "normal" : "chill";
      applyPrefs();
      saveState();
      showToast(state.prefs.density === "chill" ? "Đã bật chế độ gọn" : "Đã trở về chế độ chuẩn");
      return;
    }
    if (t.id === "btn-font-dec") {
      state.prefs.fontSize = Math.max(14, state.prefs.fontSize - 0.5);
      applyPrefs();
      saveState();
      return;
    }
    if (t.id === "btn-font-inc") {
      state.prefs.fontSize = Math.min(21, state.prefs.fontSize + 0.5);
      applyPrefs();
      saveState();
      return;
    }
    if (t.id === "btn-reset-progress") {
      if (confirm("Đặt lại toàn bộ tiến độ học tập?")) {
        localStorage.removeItem(STORAGE_KEY);
        state = structuredClone(DEFAULT_STATE);
        applyPrefs();
        updateGlobalProgress();
        render();
        showToast("Đã đặt lại tiến độ.");
      }
      return;
    }

    if (t.matches("[data-speak]")) {
      speakEn(t.dataset.speak);
      return;
    }
    if (t.matches("[data-toggle-vocab]")) {
      const id = t.dataset.toggleVocab;
      state.vocabMastered[id] = !state.vocabMastered[id];
      saveState();
      render();
      return;
    }
    if (t.matches("[data-vmode]")) {
      ui.vocabMode = t.dataset.vmode;
      if (ui.vocabMode === "quiz" && !ui.quizItems.length) startVocabQuiz();
      render();
      return;
    }
    if (t.id === "flashcard-box" && !e.target.closest("button")) {
      ui.fcFlipped = !ui.fcFlipped;
      render();
      return;
    }
    if (t.id === "fc-prev") {
      const len = getFilteredVocab().length || 1;
      ui.fcIndex = (ui.fcIndex - 1 + len) % len;
      ui.fcFlipped = false;
      render();
      return;
    }
    if (t.id === "fc-next") {
      const len = getFilteredVocab().length || 1;
      ui.fcIndex = (ui.fcIndex + 1) % len;
      ui.fcFlipped = false;
      render();
      return;
    }
    if (t.matches("[data-vquiz-pick]") && !ui.quizSelected) {
      const id = t.dataset.vquizPick;
      ui.quizSelected = id;
      const cur = ui.quizItems[ui.quizIndex].target;
      if (id === cur.id) ui.quizScore++;
      else addWrongItem({ id: `vq-${cur.id}`, kind: "Từ vựng", prompt: cur.definition, answer: `${cur.term} (${cur.vi})` });
      render();
      return;
    }
    if (t.id === "btn-next-vquiz") {
      ui.quizIndex++;
      ui.quizSelected = null;
      render();
      return;
    }
    if (t.id === "btn-restart-vquiz") {
      startVocabQuiz();
      render();
      return;
    }

    if (t.matches("[data-p3sub]")) {
      ui.part3Sub = t.dataset.p3sub;
      render();
      return;
    }

    if (t.id === "btn-mixed-new") {
      generateMixedTest();
      render();
      return;
    }
    if (t.id === "btn-timer-toggle") {
      if (ui.mixedTimerRunning) {
        clearInterval(ui.mixedInterval);
        ui.mixedTimerRunning = false;
      } else {
        ui.mixedTimerRunning = true;
        ui.mixedInterval = setInterval(() => {
          if (ui.mixedTimerSec > 0) {
            ui.mixedTimerSec--;
            const el = document.getElementById("mock-clock");
            if (el) el.textContent = formatClock(ui.mixedTimerSec);
          } else {
            clearInterval(ui.mixedInterval);
            ui.mixedTimerRunning = false;
            showToast("Hết 20 phút làm bài Tổng Ôn!");
          }
        }, 1000);
      }
      render();
      return;
    }
    if (t.id === "btn-timer-reset") {
      clearInterval(ui.mixedInterval);
      ui.mixedTimerRunning = false;
      ui.mixedTimerSec = 20 * 60;
      render();
      return;
    }
    if (t.matches("[data-mx-abcd]") && !ui.mixedChecked) {
      ui.mixedAbcd[t.dataset.mxAbcd] = t.dataset.mxOpt;
      render();
      return;
    }
    if (t.id === "btn-mixed-submit") {
      const m = ui.mixedTest;
      ui.mixedChecked = true;
      clearInterval(ui.mixedInterval);
      ui.mixedTimerRunning = false;
      let ok = 0;
      m.matchup.items.forEach((it) => {
        if (ui.mixedMu[it.num] === it.answer) ok++;
      });
      m.abcd.forEach((it) => {
        if (ui.mixedAbcd[it.id] === it.answer) ok++;
      });
      m.spell.forEach((it) => {
        if ((ui.mixedSpell[it.id] || "").trim().toLowerCase() === it.term.toLowerCase()) ok++;
      });
      const total = Math.round((ok / 20) * 10 * 100) / 100;
      state.mockHistory.push({ total, correct: ok, date: new Date().toISOString().slice(0, 10) });
      saveState();
      showToast(`Đã chấm Tổng Ôn: ${ok}/20 câu (${total.toFixed(2)} / 10.0đ)`);
      render();
      return;
    }
  });

  document.addEventListener("change", (e) => {
    const t = e.target;
    if (state.tab === "part1" && part1Master.handleChange(t)) return;
    if (t.id === "vocab-unit-filter") {
      ui.vocabUnit = t.value;
      ui.fcIndex = 0;
      render();
    } else if (t.id === "vocab-unmastered") {
      ui.vocabOnlyUnmastered = t.checked;
      ui.fcIndex = 0;
      render();
    } else if (t.id === "drill-type") {
      ui.drillType = t.value;
      render();
    } else if (t.matches("[data-mx-mu]")) {
      ui.mixedMu[Number(t.dataset.mxMu)] = t.value;
    }
  });

  document.addEventListener("input", (e) => {
    const t = e.target;
    if (state.tab === "part1" && part1Master.handleInput(t)) return;
    if (state.tab === "part2" && part2Master.handleInput(t)) return;
    if (t.id === "range-font-size") {
      state.prefs.fontSize = Number(t.value);
      applyPrefs();
      saveState();
    } else if (t.id === "range-warmth") {
      state.prefs.warmth = Number(t.value);
      applyPrefs();
      saveState();
    } else if (t.id === "vocab-search") {
      ui.vocabQuery = t.value;
      ui.fcIndex = 0;
      render();
      const inp = document.getElementById("vocab-search");
      if (inp) {
        inp.focus();
        inp.setSelectionRange(inp.value.length, inp.value.length);
      }
    } else if (t.id === "drill-textarea") {
      ui.drillText = t.value;
      const box = t.closest(".grid-2").children[1];
      const res = ui.drillText.trim() ? evaluateWritingPractice(ui.drillText, ui.drillType) : null;
      if (box) {
        box.innerHTML = !res
          ? `<h3 style="margin-top:0;">Kiểm tra cấu trúc &amp; văn phong</h3><div class="alert">Gõ bài viết bên trái để kiểm tra số từ, bố cục đoạn và quy tắc chào–kết chuẩn Anh–Anh.</div>`
          : `
            <h3 style="margin-top:0;">Kiểm tra cấu trúc &amp; văn phong</h3>
            <div class="stat-card" style="margin-bottom:12px;">
              <div class="stat-label">Thống kê bài viết</div>
              <div class="stat-value">${res.words} từ · ${res.paragraphs} đoạn</div>
            </div>
            ${res.notes.length ? `<div class="alert alert-warn" style="margin-bottom:10px;">${res.notes.map((x) => `<div>• ${esc(x)}</div>`).join("")}</div>` : ""}
            ${res.passed.length ? `<div class="alert alert-done">${res.passed.map((x) => `<div>${esc(x)}</div>`).join("")}</div>` : ""}
          `;
      }
    } else if (t.matches("[data-mx-spell]")) {
      ui.mixedSpell[t.dataset.mxSpell] = t.value;
    }
  });

  document.addEventListener("keydown", (e) => {
    if (state.tab === "part1" && part1Master.handleKeydown(e, render)) return;
    if (state.tab === "vocab" && ui.vocabMode === "flashcard" && document.activeElement.tagName !== "INPUT") {
      if (e.code === "Space") {
        e.preventDefault();
        ui.fcFlipped = !ui.fcFlipped;
        render();
      } else if (e.code === "ArrowRight") {
        const len = getFilteredVocab().length || 1;
        ui.fcIndex = (ui.fcIndex + 1) % len;
        ui.fcFlipped = false;
        render();
      } else if (e.code === "ArrowLeft") {
        const len = getFilteredVocab().length || 1;
        ui.fcIndex = (ui.fcIndex - 1 + len) % len;
        ui.fcFlipped = false;
        render();
      }
    }
  });

  document.addEventListener("click", (e) => {
    const pop = document.getElementById("appearance-popover");
    const btn = document.getElementById("btn-appearance");
    if (!pop.hidden && !pop.contains(e.target) && !btn.contains(e.target)) {
      pop.hidden = true;
      btn.setAttribute("aria-expanded", "false");
    }
  });

  applyPrefs();
  updateGlobalProgress();
  switchTab(state.tab);
})();
