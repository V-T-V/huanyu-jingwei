/* ═══════════ 審宇经纬 · 舆图（Leaflet · 州点 + 县微点 + 道色） ═══════════ */

var HYMAP = (() => {
  var map, tileLayer = null, tileErrs = 0;
  var zhouLayer = L.layerGroup();
  var xianLayer = L.layerGroup();
  var selName = null, selDao = null;
  var daoColorMode = true;
  var onZhou = null;      // 回调：州被点选
  var onXian = null;      // 回调：县被点选

  function init() {
    map = L.map("map", {
      attributionControl: false, zoomControl: true,
      center: CONF.center, zoom: CONF.zoom,
      maxBounds: CONF.bounds, maxBoundsViscosity: .55,
      minZoom: 4, maxZoom: 10,
    });
    var c = BASEMAPS.physical;
    tileLayer = L.tileLayer(c.url, { maxZoom: c.maxZoom, maxNativeZoom: c.maxNative });
    tileLayer.addTo(map);
    tileLayer.on("tileerror", function () { tileErrs++; });
    xianLayer.addTo(map);
    zhouLayer.addTo(map);
    map.on("zoomend", renderXian);
    /* 州印界面遮挡：平移结束后排一次；面板开合不触发 moveend，class 一变即按终位补排（面板量布局盒，见 hideBuriedSeals） */
    map.on("moveend", hideBuriedSeals);
    var pn0 = document.getElementById("panel");
    if (pn0) new MutationObserver(hideBuriedSeals)
      .observe(pn0, { attributes: true, attributeFilter: ["class"] });
    /* 手机纲目抽屉开合同理：body.rail-open 一变即排一次（收起那一拍抽屉还在原位，隐着的照旧），滑动 300ms 收尾再排一次 */
    new MutationObserver(function () { hideBuriedSeals(); setTimeout(hideBuriedSeals, 330); })
      .observe(document.body, { attributes: true, attributeFilter: ["class"] });
    map.on("click", function () { if (typeof HYAPP !== "undefined" && HYAPP.deselect) HYAPP.deselect(); });
  }

  function daoOf(z) { return z.dao; }
  function colorOf(z) {
    return daoColorMode ? (DAOCOLORS[daoOf(z)] || "#8b8069") : "#2f5d70";
  }

  /* ── 界面遮挡：州印被左栏 / 页签 / 检索框 / 循读栏 / 底栏 / 已开面板探进印框超过 2px 即隐去 ──
     州印既是点又是名（首字方印），压着边线就只剩半截字（「润州」见「润」、「凉州」被左栏吃掉左半）。
     印框之内字旁只剩约 2px 余白：遮挡物探进来超过 2px 就是压字；只缺一角的留着。不按面积比例判——
     12px 的小方印缺三成面积，字已被吃掉一角（汉志「河內」只被面板压去三成面积，「內」字却少了三分之一）。
     平移结束后、面板开合后排一次。
     面板量布局盒（offsetLeft / offsetWidth，与 viewInsets 同法），不量 getBoundingClientRect：滑入是 transform 过渡，
     开屏负载重时会拖过 1 秒——「class 变化后等一拍再排」与飞行收尾的 moveend 都可能落在滑入途中，量到的是途中的矩形，
     终位之下的州印没隐去、此后再无人排（实测 5 次漏 3 次）。布局盒不受变换影响：class 一变即按终位排 */
  function hideBuriedSeals() {
    var obst = ["#rail", "#railtoggle", "#modes", "#searchwrap", "#readerbar", "#fbar", "#map .leaflet-control-zoom"]
      .map(function (s) { return document.querySelector(s); })
      .filter(function (e) { return e && e.getBoundingClientRect().width > 0; })
      .map(function (e) { return e.getBoundingClientRect(); });
    var pn = document.getElementById("panel");
    if (pn && pn.classList.contains("open")) {
      obst.push({ left: pn.offsetLeft, top: pn.offsetTop, right: pn.offsetLeft + pn.offsetWidth, bottom: pn.offsetTop + pn.offsetHeight });
    }
    /* 窗口边同理：州印的印框越出地图容器超过 2px，露出的也是半截。容器之外按四条遮挡带算，与界面遮挡物走同一条判法 */
    var cr = map.getContainer().getBoundingClientRect();
    obst.push(
      { left: cr.left - 1e4, top: cr.top - 1e4, right: cr.left, bottom: cr.bottom + 1e4 },
      { left: cr.right, top: cr.top - 1e4, right: cr.right + 1e4, bottom: cr.bottom + 1e4 },
      { left: cr.left - 1e4, top: cr.top - 1e4, right: cr.right + 1e4, bottom: cr.top },
      { left: cr.left - 1e4, top: cr.bottom, right: cr.right + 1e4, bottom: cr.bottom + 1e4 });
    zhouLayer.eachLayer(function (m) {
      var el = m.getElement();
      if (!el) return;
      el.style.display = "";
      var r = el.getBoundingClientRect();
      if (!r.width) return;
      var buried = obst.some(function (p) {
        var w = Math.min(r.right, p.right) - Math.max(r.left, p.left) - 2;
        var h = Math.min(r.bottom, p.bottom) - Math.max(r.top, p.top) - 2;
        return w > 0 && h > 0;
      });
      if (buried) el.style.display = "none";
    });
  }

  /* ── 州治印章点 ── */
  function render() {
    zhouLayer.clearLayers();
    var shown = HY.zhou.filter(function (z) { return z.c && (!selDao || z.dao === selDao); });
    shown.forEach(function (z) {
      var sel = z.n === selName;
      var size = z.xian.length >= 10 ? 17 : z.xian.length >= 5 ? 14 : 12;
      var icon = L.divIcon({
        className: "",
        html: '<span class="zhoudot' + (sel ? " sel" : "") + '" style="width:' + size + "px;height:" + size +
              "px;color:" + colorOf(z) + ";font-size:" + (size - 4) + 'px">' + z.n.charAt(0) + "</span>",
        iconSize: [size, size], iconAnchor: [size / 2, size / 2],
      });
      var m = L.marker(z.c, { icon: icon });
      m.bindTooltip(z.n + (z.now ? " · 今" + z.now : "") + " · " + z.xian.length + "縣",
        { direction: "top", opacity: .95, className: "ftip" });
      m.on("click", function (e) {
        L.DomEvent.stopPropagation(e);
        onZhou && onZhou(z);
      });
      m.addTo(zhouLayer);
    });
    hideBuriedSeals();
    /* 未定位州：不入图（计数见关于页） */
  }

  /* ── 县微点（附郭=州治；三角化推算 zoom≥6） ── */
  function renderXian() {
    xianLayer.clearLayers();
    if (!map || map.getZoom() < 6) return;
    var box = map.getBounds();
    HY.zhou.forEach(function (z) {
      if (selDao && z.dao !== selDao) return;
      if (!z.c || !box.contains(z.c)) return;
      z.xian.forEach(function (x) {
        if (!x.c || x.src === "fu") return;   // 附郭与州印重合, 不叠点
        var dot = L.circleMarker(x.c, {
          radius: 2.6, color: "rgba(246,239,220,.85)", weight: 1,
          fillColor: colorOf(z), fillOpacity: x.src === "tri" ? .85 : 1,
        });
        dot.bindTooltip(x.n + "縣" + (x.d ? " · " + x.d + "（三角化推算）" : "") + " · 隸" + z.n,
          { direction: "top", opacity: .95, className: "ftip" });
        dot.on("click", function (e) {
          L.DomEvent.stopPropagation(e);
          onXian && onXian(z, x);
        });
        dot.addTo(xianLayer);
      });
    });
  }

  /* ── 面板遮挡下的可视留白（容器像素；旗舰站 viewInsets 同构——建站时未抄全，
     此前点目标一律按整窗居中：面板开着时目标挤在右侧、离面板左缘只余百余像素）。
     open：true = 随后必开面板（openZhou、检索点县、面板内「圖上觀之」皆先飞后给 #panel 加 .open；
     循读态点州条目则面板本就开着）；缺省 = 按面板当前开合计（道选不开新面板，照旧计）。
     本站面板常驻 DOM、以 translateX 滑入滑出（并无 display:none），开合只认 .open class；
     位置按布局盒量（offsetLeft / offsetTop），不受 .34s 滑入动画进度影响。
     窄屏面板若改在底部成抽屉（布局盒上缘落在容器下段）→ 让下；否则是右侧卷宗 → 让右。
     面板横跨整幅时无可让之位，不让。 */
  function viewInsets(open) {
    var sz = map.getSize(), ins = { l: 24, t: 55, r: 12, b: 50 };   /* 基础留白实测：顶栏（页签 49 / 检索框 48）下缘 +6，底栏上缘 44 +6 */
    var rr = document.getElementById("rail"), pn = document.getElementById("panel");
    var tg = document.getElementById("railtoggle");
    /* 手机抽屉态（「纲目」按钮显示着）：面板开着、随后必开，或抽屉正拉着（点道、点州都随即开面板，抽屉即收）——只留基础留白；
         平时只让「纲目」按钮。不按拉开的抽屉 / 挪到抽屉右沿的按钮量：取景那一拍它们随即退场，按它们让位，关面板后目标偏到一侧
         （实测：留白 282px，一道的州印挤在右侧 96px 窄带里）。屏外的左栏不能量矩形：宽度照旧 >0，滑动途中还量到半截 */
      if (tg && getComputedStyle(tg).display !== "none") {
        if (open === true || pn.classList.contains("open") || document.body.classList.contains("rail-open")) { /* 不让 */ }
        else ins.l = Math.max(ins.l, tg.getBoundingClientRect().right + 12);
      } else if (rr && rr.getBoundingClientRect().width > 0) ins.l = Math.max(ins.l, rr.getBoundingClientRect().right + 24);
    if (pn && (open === true || pn.classList.contains("open"))) {
      /* 抽屉还是卷宗看布局盒上缘：抽屉贴底（上缘落在容器下段），卷宗自顶栏下沿起。不能问计算样式 top 是否为 auto——
         定位元素的 top 解析值是用值（像素），抽屉也返回 "248px" */
      if (pn.offsetTop > sz.y * .25) ins.b = Math.max(ins.b, sz.y - pn.offsetTop + 12);
      else ins.r = Math.max(ins.r, sz.x - pn.offsetLeft + 12);
    }
    /* 留白不按比例收（旗舰的 .58/.6 收缩在这里反而不利）：窗口越窄，收剩的偏移越把目标推向面板边线、把取景挤到面板底下
       （梦华实测：1100 宽落点偏离带正中 47px；390 手机全屏卷宗下落点 x=95，正中应为 201）。只在面板横跨整幅（窄屏全屏卷宗，左右无可让之位）或竖跨整幅时不让——
       关掉面板后目标仍在正中 */
    if (ins.l + ins.r >= sz.x) ins.r = 12;
    if (ins.t + ins.b >= sz.y) ins.b = 50;
    return ins;
  }
  /* 点目标飞行：视心 = 目标 + (r−l)/2, (b−t)/2，目标即落在未被遮挡区的中心。
     按飞行收尾的那一级投影（旗舰 safeFlyTo 同口径）：动画态 flyTo 收尾不经 _limitZoom、不吸附缩放，传入级数原样生效
     （select 的 max(zoom,6.6) 若先吸附到 7 再投影，目标偏约 31px）；仅 animate:false / 无 3D 变换
     （flyTo 转交 setView、会吸附）才按吸附后的级别投影 */
  function flyFocus(pos, zoom, opts) {
    var i = viewInsets(true), any3d = L.Browser.any3d, snap = any3d ? map.options.zoomSnap : 1;
    var z = (any3d && !(opts && opts.animate === false)) || !snap ? zoom
      : Math.max(map.getMinZoom(), Math.min(map.getMaxZoom(), Math.round(zoom / snap) * snap));
    var p = map.project(pos, z);
    p.x += (i.r - i.l) / 2; p.y += (i.b - i.t) / 2;
    map.flyTo(map.unproject(p, zoom), zoom, opts);
  }

  function select(name, opt) {
    selName = name;
    var z = HY.zhou.find(function (x) { return x.n === name; });
    render();
    renderXian();
    if (z && z.c && (!opt || opt.fly !== false)) {
      flyFocus(z.c, Math.max(map.getZoom(), 6.6), { duration: 1.0 });
    }
  }
  function selectDao(dao) {
    selDao = dao ? ((HY.daos.find(function (d) { return d.id === dao; }) || {}).name || dao) : null;
    render();
    renderXian();
    if (dao) {
      /* 取景点集须用换算后的道名（selDao）——实参常是道 id（rail/深链），而 z.dao 存的是道名：
         此前按实参过滤恒得空集，flyToBounds 一次也没飞过（建站即如此的哑飞） */
      var pts = HY.zhou.filter(function (z) { return z.dao === selDao && z.c; }).map(function (z) { return z.c; });
      /* 范围取景让位：留白直接作取景 padding（道选不开新面板，按面板当前开合计） */
      if (pts.length) {
        var i = viewInsets();
        map.flyToBounds(L.latLngBounds(pts).pad(.22),
          { duration: 1.1, paddingTopLeft: [i.l, i.t], paddingBottomRight: [i.r, i.b] });
      }
    }
  }
  function toggleDaoColor() {
    daoColorMode = !daoColorMode;
    render();
    renderXian();
    return daoColorMode;
  }

  /* 检索点县 / 面板「圖上觀之」的公开入口——二者随后都开（换）面板，按随后必开让位 */
  function flyTo(c, zoom) {
    if (!map) return;
    flyFocus(c, zoom || 7, { duration: .9 });
  }

  return {
    init: init, render: render, renderXian: renderXian,
    select: select, selectDao: selectDao, toggleDaoColor: toggleDaoColor, flyTo: flyTo,
    get map() { return map; },
    set onZhou(fn) { onZhou = fn; },
    set onXian(fn) { onXian = fn; },
  };
})();
window.HYMAP = HYMAP;
