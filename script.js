// 소개 탭 전환
const tabs = document.querySelectorAll(".tab");
const panels = document.querySelectorAll(".tab-panel");

tabs.forEach((tab) => {
  tab.addEventListener("click", () => {
    const target = tab.dataset.tab;

    tabs.forEach((t) => {
      const active = t === tab;
      t.classList.toggle("is-active", active);
      t.setAttribute("aria-selected", active ? "true" : "false");
    });

    panels.forEach((panel) => {
      panel.classList.toggle("is-active", panel.dataset.panel === target);
    });
  });
});

// 작업 카드 펼치기 / 접기
document.querySelectorAll(".card-head").forEach((head) => {
  head.addEventListener("click", () => {
    const card = head.closest(".card");
    const open = card.classList.toggle("is-open");
    head.setAttribute("aria-expanded", open ? "true" : "false");
    const toggle = head.querySelector(".card-toggle");
    if (toggle) toggle.textContent = open ? "−" : "+";
  });
});

// 기록 타임라인 펼치기 / 접기
document.querySelectorAll(".timeline-head").forEach((head) => {
  head.addEventListener("click", () => {
    const item = head.closest("li");
    const open = item.classList.toggle("is-open");
    head.setAttribute("aria-expanded", open ? "true" : "false");
  });
});

// 스크롤하면 섹션이 부드럽게 등장
const revealEls = document.querySelectorAll(".reveal");

if ("IntersectionObserver" in window) {
  const observer = new IntersectionObserver(
    (entries) => {
      entries.forEach((entry) => {
        if (entry.isIntersecting) {
          entry.target.classList.add("is-visible");
          observer.unobserve(entry.target);
        }
      });
    },
    { threshold: 0.12 }
  );

  revealEls.forEach((el) => observer.observe(el));
} else {
  // IntersectionObserver를 지원하지 않는 환경에서는 바로 보이게
  revealEls.forEach((el) => el.classList.add("is-visible"));
}

// 마우스를 따라다니는 반짝임 효과
(function () {
  const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  if (reduceMotion) return;

  const sparkles = ["✦", "✧", "❄", "✨", "⭐"];
  let last = 0;

  document.addEventListener("pointermove", (e) => {
    const now = Date.now();
    if (now - last < 90) return; // 너무 자주 생기지 않게 조절
    last = now;

    const s = document.createElement("span");
    s.className = "sparkle";
    s.textContent = sparkles[Math.floor(Math.random() * sparkles.length)];
    s.style.left = e.clientX + "px";
    s.style.top = e.clientY + "px";
    s.style.color = Math.random() > 0.5 ? "#c99a2e" : "#7b1e2b";
    document.body.appendChild(s);

    setTimeout(() => s.remove(), 800);
  });
})();

// ===== 좋아요 (브라우저 → Supabase 직접, anon public 키) =====
(function () {
  const cfg = window.SUPABASE_CONFIG || {};
  const configured =
    cfg.url &&
    cfg.anonKey &&
    !cfg.url.includes("여기에") &&
    !cfg.anonKey.includes("여기에");

  const likeButton = document.getElementById("like-button");
  const likeCountEl = document.getElementById("like-count");

  // 설정이 아직 안 됐으면 좋아요만 안내하고 중단 (방명록은 아래 별도 블록에서 동작)
  if (!configured || !window.supabase) {
    if (likeCountEl) likeCountEl.textContent = "–";
    if (likeButton) {
      likeButton.addEventListener("click", () => {
        alert("좋아요 기능은 Supabase 설정 후 작동해요. (supabase-config.js에 URL과 키를 넣어 주세요.)");
      });
    }
    return;
  }

  const client = window.supabase.createClient(cfg.url, cfg.anonKey);

  // ---------- 좋아요 ----------
  async function loadLikes() {
    const { data, error } = await client
      .from("likes")
      .select("count")
      .eq("id", 1)
      .single();
    if (error) {
      console.error("좋아요 불러오기 실패:", error.message);
      return;
    }
    if (likeCountEl) likeCountEl.textContent = data.count;
  }

  async function addLike() {
    if (!likeButton) return;
    likeButton.disabled = true;
    // 낙관적 업데이트: 눌리자마자 숫자부터 올림
    const prev = parseInt(likeCountEl.textContent, 10);
    if (!Number.isNaN(prev)) likeCountEl.textContent = prev + 1;
    likeButton.classList.add("is-liked");

    const { data, error } = await client.rpc("increment_likes");
    if (error) {
      console.error("좋아요 실패:", error.message);
      if (!Number.isNaN(prev)) likeCountEl.textContent = prev; // 롤백
      likeButton.classList.remove("is-liked");
      likeButton.disabled = false; // 실패했을 때만 다시 눌러 재시도 가능
      return;
    }
    if (typeof data === "number") {
      likeCountEl.textContent = data; // 서버 실제 값으로 보정
    }
    // 성공: 이번 방문 동안 중복 클릭 방지 (버튼은 비활성 유지)
    // 하트와 숫자 span은 그대로 두고 "좋아요" 라벨만 "완료"로 바꿈
    const likeText = likeButton.querySelector(".like-text");
    if (likeText) likeText.textContent = "완료";
  }

  if (likeButton) {
    likeButton.addEventListener("click", addLike);
    loadLikes();
  }
})();

// ===== 방명록 (브라우저 → Netlify Function → Supabase) =====
// 브라우저는 Supabase에 직접 접근하지 않고 /api/guestbook 서버 함수를 거칩니다.
// 따라서 supabase-config.js 설정 여부와 무관하게 동작합니다.
(function () {
  const gbForm = document.getElementById("guestbook-form");
  const gbList = document.getElementById("guestbook-list");
  const gbEmpty = document.getElementById("guestbook-empty");
  const gbStatus = document.getElementById("gb-status");
  const gbSubmit = document.getElementById("gb-submit");

  function escapeHtml(str) {
    return str.replace(/[&<>"']/g, (c) => ({
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      '"': "&quot;",
      "'": "&#39;",
    }[c]));
  }

  function formatDate(iso) {
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return "";
    return d.toLocaleDateString("ko-KR", {
      year: "numeric",
      month: "long",
      day: "numeric",
    });
  }

  function renderMessages(rows) {
    if (!gbList) return;
    // 기존 메시지 항목 제거 (빈 안내는 제어용으로 둠)
    gbList.querySelectorAll(".guestbook-item").forEach((el) => el.remove());

    if (!rows || rows.length === 0) {
      if (gbEmpty) gbEmpty.style.display = "";
      return;
    }
    if (gbEmpty) gbEmpty.style.display = "none";

    rows.forEach((row) => {
      const li = document.createElement("li");
      li.className = "guestbook-item";
      li.innerHTML =
        '<div class="gb-head">' +
        '<span class="gb-name">' + escapeHtml(row.name) + "</span>" +
        '<span class="gb-date">' + formatDate(row.created_at) + "</span>" +
        "</div>" +
        '<p class="gb-message">' + escapeHtml(row.message) + "</p>";
      gbList.appendChild(li);
    });
  }

  // 방명록은 서버 함수(/api/guestbook)를 거칩니다. (브라우저 → 함수 → Supabase)
  async function loadGuestbook() {
    try {
      const res = await fetch("/api/guestbook", { method: "GET" });
      const body = await res.json();
      if (!res.ok) {
        console.error("방명록 불러오기 실패:", body.error);
        if (gbStatus) gbStatus.textContent = "방명록을 불러오지 못했어요.";
        return;
      }
      renderMessages(body.items);
    } catch (err) {
      console.error("방명록 불러오기 실패:", err.message);
      if (gbStatus) gbStatus.textContent = "방명록을 불러오지 못했어요.";
    }
  }

  async function submitGuestbook(e) {
    e.preventDefault();
    const nameEl = document.getElementById("gb-name");
    const msgEl = document.getElementById("gb-message");
    const name = nameEl.value.trim();
    const message = msgEl.value.trim();

    if (!name || !message) {
      if (gbStatus) gbStatus.textContent = "이름과 메시지를 모두 입력해 주세요.";
      return;
    }

    if (gbSubmit) gbSubmit.disabled = true;
    if (gbStatus) gbStatus.textContent = "남기는 중...";

    try {
      const res = await fetch("/api/guestbook", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name, message }),
      });
      const body = await res.json();

      if (!res.ok) {
        console.error("방명록 저장 실패:", body.error);
        if (gbStatus) gbStatus.textContent = body.error || "저장에 실패했어요. 잠시 후 다시 시도해 주세요.";
      } else {
        if (gbStatus) gbStatus.textContent = "남겨 주셔서 고마워요!";
        nameEl.value = "";
        msgEl.value = "";
        await loadGuestbook();
      }
    } catch (err) {
      console.error("방명록 저장 실패:", err.message);
      if (gbStatus) gbStatus.textContent = "저장에 실패했어요. 잠시 후 다시 시도해 주세요.";
    }
    if (gbSubmit) gbSubmit.disabled = false;
  }

  if (gbForm) {
    gbForm.addEventListener("submit", submitGuestbook);
    loadGuestbook();
  }
})();

// ===== 스크롤 진행 표시줄 + 현재 섹션 메뉴 하이라이트 =====
(function () {
  const progressBar = document.getElementById("scroll-progress-bar");

  // 헤더 메뉴의 #앵커 링크만 수집 (href가 "#..."로 시작)
  const navLinks = Array.from(
    document.querySelectorAll('.site-header nav a[href^="#"]')
  );

  // 각 링크가 가리키는 섹션 요소를 매핑
  const sections = navLinks
    .map((link) => {
      const id = link.getAttribute("href").slice(1);
      const el = id ? document.getElementById(id) : null;
      return el ? { link, el } : null;
    })
    .filter(Boolean);

  function onScroll() {
    // 1) 진행바: 문서 전체에서 읽은 비율
    if (progressBar) {
      const scrollTop = window.scrollY || document.documentElement.scrollTop;
      const docHeight =
        document.documentElement.scrollHeight - window.innerHeight;
      const ratio = docHeight > 0 ? scrollTop / docHeight : 0;
      progressBar.style.width = Math.min(100, Math.max(0, ratio * 100)) + "%";
    }

    // 2) 현재 섹션 하이라이트: 뷰포트 상단 기준에서 가장 가까운 섹션
    if (sections.length) {
      const marker = window.innerHeight * 0.3; // 화면 위쪽 30% 지점을 기준선으로
      let current = sections[0];
      for (const s of sections) {
        if (s.el.getBoundingClientRect().top <= marker) {
          current = s;
        }
      }
      sections.forEach((s) => {
        const active = s === current;
        s.link.classList.toggle("is-current", active);
        if (active) {
          s.link.setAttribute("aria-current", "true");
        } else {
          s.link.removeAttribute("aria-current");
        }
      });
    }
  }

  // 스크롤/리사이즈 때마다 갱신 (rAF로 부드럽게)
  let ticking = false;
  function requestTick() {
    if (!ticking) {
      window.requestAnimationFrame(() => {
        onScroll();
        ticking = false;
      });
      ticking = true;
    }
  }

  window.addEventListener("scroll", requestTick, { passive: true });
  window.addEventListener("resize", requestTick);
  onScroll(); // 첫 진입 시 1회 실행
})();

// ===== 갤러그 게임 링크: 클릭 시 로딩 안내 =====
// 게임은 별도 페이지(/galage/)로 이동하며, 네트워크 상황에 따라
// 전환이 느릴 수 있어요. 클릭하면 "불러오는 중" 안내를 보여 줘서
// 사용자가 반응이 없다고 오해하지 않도록 합니다.
(function () {
  const link = document.getElementById("galaga-link");
  const loading = document.getElementById("galaga-loading");
  if (!link || !loading) return;

  link.addEventListener("click", () => {
    loading.hidden = false;
    link.classList.add("is-loading");
  });

  // 뒤로 가기로 돌아왔을 때는 안내를 다시 숨김 (bfcache 대응)
  window.addEventListener("pageshow", () => {
    loading.hidden = true;
    link.classList.remove("is-loading");
  });
})();
