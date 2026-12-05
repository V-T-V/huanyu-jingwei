/* ═══════════ 寰宇经纬 · 应用主控（模式 / 深链 / 启动） ═══════════ */

var HYAPP = (() => {
  var mode = "yutu";
  var st = { dao: null, zhou: null, search: null, xr: "fy" };

  function setMode(m) {
    mode = m;
    document.querySelectorAll("#modes .mode").forEach(function (b) {
      b.classList.toggle("active", b.dataset.mode === m);
    });
    document.body.className = document.body.className.replace(/m-\w+/g, "").trim() + " m-" + m;
    document.getElementById("modelabel").textContent =
      m === "yutu" ? "舆图" : m === "fen" ? "分道" : m === "duizhao" ? "对照" : "关于";
    document.getElementById("modenote") && (document.getElementById("modenote").textContent =
      m === "yutu" ? DAO_NOTE.yutu : m === "fen" ? DAO_NOTE.fen :
      m === "duizhao" ? DAO_NOTE.duizhao : DAO_NOTE.about);
    if (m === "about") HYPANEL.openAbout();
    if (m === "duizhao") HYPANEL.openXref(st.xr);
  }

  /* 对照页签双子页：fy=宋↔明（默认） · yh=宋↔唐（唐志对照） */
  function setXref(sub) {
    st.xr = sub === "yh" ? "yh" : "fy";
    if (mode !== "duizhao") setMode("duizhao");
    else HYPANEL.openXref(st.xr);
    syncHash();
  }

  function openDao(daoId, fly) {
    var d = HY.daos.find(function (x) { return x.id === daoId; });
    if (!d) return;
    st.dao = daoId; st.zhou = null;
    setMode("yutu");
    HYMAP.selectDao(daoId);
    HYRAIL.expand(daoId);
    HYPANEL.openDao(daoId);
    syncHash();
  }

  function openZhou(name) {
    var z = HY.zhou.find(function (x) { return x.n === name; });
    if (!z) return;
    st.dao = (HY.daos.find(function (d) { return d.name === z.dao; }) || {}).id || null;
    st.zhou = name;
    setMode("yutu");
    HYMAP.select(name);
    if (st.dao) HYRAIL.expand(st.dao);
    HYRAIL.highlightZhou(name);
    HYPANEL.openZhou(z);
    syncHash();
  }

  /* 阅读态内点州条目：仅切面板，不退出阅读 */
  function openZhouCardOnly(name) {
    var z = HY.zhou.find(function (x) { return x.n === name; });
    if (z) HYPANEL.openZhou(z);
    st.zhou = name;
  }

  function deselect() {
    st.dao = null; st.zhou = null;
    HYMAP.selectDao(null);
    HYMAP.select(null);
    HYRAIL.highlightZhou(null);
    syncHash();
  }

  function syncHash() {
    var h = [];
    h.push("mode=" + mode);
    if (st.dao) h.push("dao=" + st.dao);
    if (st.zhou) h.push("zhou=" + encodeURIComponent(st.zhou));
    if (st.search) h.push("search=" + encodeURIComponent(st.search));
    if (mode === "duizhao" && st.xr === "yh") h.push("xr=yh");
    if (HYREADER.curDao && mode === "fen") h.push("read=" + HYREADER.curDao);
    history.replaceState(null, "", "#" + h.join("&"));
  }

  function fromHash() {
    var q = {};
    location.hash.replace(/^#/, "").split("&").forEach(function (kv) {
      var p = kv.split("=");
      q[p[0]] = decodeURIComponent(p[1] || "");
    });
    if (q.zhou && HY.zhou.some(function (z) { return z.n === q.zhou; })) { openZhou(q.zhou); return; }
    if (q.dao && HY.daos.some(function (d) { return d.id === q.dao; })) { openDao(q.dao); }
    if (q.read && q.read !== "undefined") { HYREADER.openDao(q.read); }
    if (q.search) {
      var si = document.getElementById("search");
      si.value = q.search;
      HYSEARCH.run(q.search);
    }
    if (q.mode === "about") setMode("about");
    if (q.mode === "duizhao") { if (q.xr === "yh") st.xr = "yh"; setMode("duizhao"); }
  }

  /* 全文检索定位后高亮 */
  function highlightTerm(term) {
    var pbody = HYPANEL.pbody;
    var html = pbody.innerHTML;
    try {
      var re = new RegExp("(" + term.replace(/[.*+?^${}()|[\]\\]/g, "\\$&") + ")", "g");
      pbody.innerHTML = html.replace(re, "<mark>$1</mark>");
    } catch (e) {}
  }

  function elBind(id) { var el = document.getElementById(id); return el || { set onclick(f) {} }; }
  function bindUI() {
    document.querySelectorAll("#modes .mode").forEach(function (b) {
      b.onclick = function () {
        setMode(b.dataset.mode);
        if (b.dataset.mode === "about" || b.dataset.mode === "duizhao") syncHash();
      };
    });
    elBind("pclose").onclick = function () {
      HYPANEL.hide();
      HYREADER.close();
    };
    document.getElementById("bmtoggle");
    elBind("daotoggle").onclick = function () {
      var on = HYMAP.toggleDaoColor();
      this.classList.toggle("on", on);
      this.textContent = on ? "◈ 道色" : "◈ 单色";
    };
    elBind("wanderlink").onclick = function () {
      var zs = HY.zhou.filter(function (z) { return z.c; });
      var z = zs[Math.floor(Math.random() * zs.length)];
      openZhou(z.n);
    };
    elBind("ftlink").onclick = function () {
      var q = document.getElementById("search").value.trim();
      if (q) HYFULL.run(q);
      else {
        document.getElementById("vname").textContent = "全書檢索";
        document.getElementById("vseal").textContent = "檢索";
        document.getElementById("pmeta").innerHTML = "<span>懶加載掃描</span>";
        HYPANEL.pbody.className = "";
        HYPANEL.pbody.innerHTML = '<div class="p-kicker">全書全文檢索</div><div class="kv">頂欄輸入詞句（≥2 字）後回車，'
          + "或點「🔍 全文」——按需加載 <b>" + (HY.stats.total_chars || 0).toLocaleString() +
          "</b> 字原文（十四分片）掃描命中，Worker 纯数据计算。</div>";
        document.getElementById("panel").classList.add("open");
        document.body.classList.remove("nopanel");
      }
    };
    elBind("nightlink").onclick = function () {
      document.body.classList.toggle("night");
      try { localStorage.setItem("hynight", document.body.classList.contains("night") ? "1" : ""); } catch (e) {}
    };
    elBind("rprev").onclick = function () { HYREADER.nav(-1); };
    elBind("rnext").onclick = function () { HYREADER.nav(1); };
    elBind("rtop").onclick = function () {
      var d = HYREADER.curDao || st.dao;
      if (d) HYREADER.openDao(d);
    };
    var go = document.querySelector("#boot .go");
    if (go) go.onclick = function () {
      document.getElementById("boot").classList.add("off");
    };
    var bt = document.getElementById("boot");
    if (bt) bt.addEventListener("click", function (e) {
      if (e.target.id === "boot") bt.classList.add("off");
    });
    document.addEventListener("keydown", function (e) {
      if (e.key === "Escape") {
        HYPANEL.hide();
        HYREADER.close();
        document.getElementById("sresults").classList.remove("open");
      }
    });
    /* 循读栏让位：栏显示着时把高度记到 --rbh、给 body 加 .rb-on，面板底沿随之让开，栏贴在面板正下方（规则见样式表响应式段）。
       用 ResizeObserver 盯栏的盒子：显示 / 隐去、折行数变了都会触发，不必在各处开合栏的地方逐个补 */
    var rbEl = document.getElementById("readerbar");
    if (rbEl && typeof ResizeObserver === "function") {
      var rbSync = function () {
        var on = !rbEl.classList.contains("hidden") && rbEl.getBoundingClientRect().width > 0;
        document.body.classList.toggle("rb-on", on);
        document.documentElement.style.setProperty("--rbh", (on ? Math.round(rbEl.getBoundingClientRect().height) : 0) + "px");
      };
      new ResizeObserver(rbSync).observe(rbEl);
    }
    /* 手机：纲目抽屉开关（学旗舰站 app.js 的 #railtoggle）。再点、点抽屉外、点条目（面板开）都收起 */
    var rt = document.getElementById("railtoggle"), railEl = document.getElementById("rail");
    if (rt && railEl) {
      var railClose = function () { document.body.classList.remove("rail-open"); };
      rt.addEventListener("click", function (e) { e.stopPropagation(); document.body.classList.toggle("rail-open"); });
      document.addEventListener("click", function (e) { if (!railEl.contains(e.target)) railClose(); });
      window.addEventListener("hashchange", railClose);
      /* 面板一开抽屉就收：本站各处各自给 #panel 加 .open，逐处补一句不如盯着它的类名（学旗舰站 panels.js 的收起） */
      new MutationObserver(railClose).observe(document.getElementById("panel"), { attributes: true, attributeFilter: ["class"] });
    }
  }

  var _inited = false;
  function init() {
    if (_inited) return;
    _inited = true;
    HYMAP.init();
    HYMAP.render();
    HYRAIL.build();
    HYSEARCH.init();
    bindUI();
    try {
      if (localStorage.getItem("hynight")) document.body.classList.add("night");
    } catch (e) {}
    /* 底栏统计 */
    var s = HY.stats;
    document.getElementById("bookstat").textContent =
      "存卷 " + s.vols_got + "/200 · 府州 " + s.zhou_count + " · 縣 " + s.xian_count;
    HYMAP.onZhou = function (z) { openZhou(z.n); };
    HYMAP.onXian = function (z, x) { HYPANEL.openXian(z, x); };
    fromHash();
    /* 序幕门须点击入图（全系列口径）；仅深链直达时即隐。
       （v7 前无哈希时 2.6s 自动放行，序幕一闪而过——主会话亲验全站唯有本站如此） */
    var bt = document.getElementById("boot");
    if (location.hash && bt) bt.classList.add("off");
  }

  function setSearch(q) { st.search = q || null; syncHash(); }

  return { init: init, setMode: setMode, setXref: setXref, openDao: openDao, openZhou: openZhou,
           setSearch: setSearch, openZhouCardOnly: openZhouCardOnly, deselect: deselect,
           syncHash: syncHash, highlightTerm: highlightTerm, get mode() { return mode; } };
})();

window.addEventListener("DOMContentLoaded", function () { HYAPP.init(); });
window.HYAPP = HYAPP;
