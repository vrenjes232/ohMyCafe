(function () {
  "use strict";

  var STORAGE_KEY = "ohmycafe_3nf_v1";
  var TABLES = ["cashiers", "customers", "items", "transactions", "transaction_details"];
  var PAYMENTS = ["Cash", "Debit Card", "Credit Card", "E-Wallet"];
  var TIERS = ["Gold", "Silver", "Regular"];
  var ROUTES = { dashboard: "dashboard", orders: "transactions", menu: "items", customers: "customers", cashiers: "cashiers", analysis: "analysis" };
  var PAGES = ["dashboard", "transactions", "items", "customers", "cashiers", "analysis"];
  var PAGE_TITLES = { dashboard: "Dashboard", transactions: "Orders", items: "Menu", customers: "Customers", cashiers: "Cashiers", analysis: "Business Analysis" };
  var PAYMENT_PILL = { "Cash": "green", "Debit Card": "blue", "Credit Card": "rose", "E-Wallet": "amber" };
  var TIER_PILL = { "Gold": "amber", "Silver": "slate", "Regular": "brown" };
  // Same hue per method as the payment pills. Fixed order Cash, Debit, Credit, E-Wallet keeps
  // green and rose apart on the donut (validated for colour-vision deficiency incl. the wrap-around pair).
  var PAYMENT_COLOR = { "Cash": "#3f8f62", "Debit Card": "#3f72a8", "Credit Card": "#c4566a", "E-Wallet": "#d9a033" };
  var SHIFTS = [
    { name: "Morning", hours: "before 12:00" },
    { name: "Afternoon", hours: "12:00 to 17:00" },
    { name: "Evening", hours: "17:00 to 21:00" },
    { name: "Night", hours: "after 21:00" }
  ];
  var shiftMeasure = "orders";
  var ID_RULES = {
    cashier: { re: /^EMP-\d{2,}$/, label: "EMP-07" },
    customer: { re: /^CUST-\d{3,}$/, label: "CUST-050" },
    item: { re: /^ITM-\d{2,}$/, label: "ITM-20" }
  };
  var MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  var MONTHS_LONG = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
  var DOW = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
  var DOW_LONG = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];
  var REMOVE_ICON = '<svg viewBox="0 0 20 20" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"><path d="M5 5l10 10M15 5L5 15"/></svg>';

  var A = window.ARCHIVE_DATA;
  var state = loadState();
  var currentPage = "dashboard";
  var formCtx = null;
  var noticeTimer = null;

  // ---------- Storage ----------
  function clone(o) { return JSON.parse(JSON.stringify(o)); }
  function validShape(d) { return d && TABLES.every(function (t) { return Array.isArray(d[t]); }); }
  function loadState() {
    try {
      var raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        var parsed = JSON.parse(raw);
        if (validShape(parsed)) return parsed;
      }
    } catch (e) { /* fall back to seed */ }
    return clone(window.SEED_DATA);
  }
  function save() {
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(state)); }
    catch (e) { showNotice("Could not save changes: " + e.message, "error"); }
  }

  // ---------- Formatting ----------
  function esc(v) {
    return String(v == null ? "" : v).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }
  function int(n) { return Math.round(n).toLocaleString("id-ID"); }
  function dec(n, d) { return n.toLocaleString("id-ID", { minimumFractionDigits: d, maximumFractionDigits: d }); }
  function idr(n) { return "Rp " + int(n); }
  function jt(n, d) { return "Rp " + dec(n / 1e6, d == null ? 1 : d) + " jt"; }
  function pct(n, d) { return dec(n * 100, d == null ? 1 : d) + "%"; }
  function $(id) { return document.getElementById(id); }
  function sum(arr, f) { return arr.reduce(function (s, x) { return s + f(x); }, 0); }

  function parseDT(s) {
    var m = /^(\d{4})-(\d{2})-(\d{2})[ T](\d{2}):(\d{2})/.exec(s || "");
    if (!m) return null;
    return { y: +m[1], mo: +m[2], d: +m[3], h: +m[4], mi: +m[5] };
  }
  function shiftOf(s) {
    var p = parseDT(s); if (!p) return "Morning";
    if (p.h < 12) return "Morning";
    if (p.h < 17) return "Afternoon";
    if (p.h < 21) return "Evening";
    return "Night";
  }
  function dayTypeOf(s) {
    var p = parseDT(s); if (!p) return "Weekday";
    var dow = new Date(p.y, p.mo - 1, p.d).getDay();
    return dow === 0 || dow === 6 ? "Weekend" : "Weekday";
  }
  function fmtDT(s) {
    var p = parseDT(s); if (!p) return s || "";
    return p.d + " " + MONTHS[p.mo - 1] + " " + p.y + ", " + (p.h < 10 ? "0" : "") + p.h + ":" + (p.mi < 10 ? "0" : "") + p.mi;
  }
  function fmtDate(iso) {
    var p = iso.split("-");
    return +p[2] + " " + MONTHS[+p[1] - 1] + " " + p[0];
  }
  function toInputDT(s) { return parseDT(s) ? s.slice(0, 10) + "T" + s.slice(11, 16) : ""; }
  function nowDT() {
    var d = new Date();
    function z(n) { return (n < 10 ? "0" : "") + n; }
    return d.getFullYear() + "-" + z(d.getMonth() + 1) + "-" + z(d.getDate()) + "T" + z(d.getHours()) + ":" + z(d.getMinutes());
  }

  // ---------- Lookups ----------
  function item(id) { return state.items.find(function (x) { return x.item_id === id; }); }
  function customer(id) { return state.customers.find(function (x) { return x.customer_id === id; }); }
  function cashier(id) { return state.cashiers.find(function (x) { return x.cashier_id === id; }); }
  function tx(id) { return state.transactions.find(function (x) { return x.transaction_id === id; }); }
  function linesOf(txId) {
    return state.transaction_details.filter(function (d) { return d.transaction_id === txId; }).map(function (d) {
      var it = item(d.item_id) || { item_name: d.item_id, category: "Uncategorized", unit_price_idr: 0 };
      return { item_id: d.item_id, name: it.item_name, category: it.category, price: it.unit_price_idr, qty: d.quantity, subtotal: d.quantity * it.unit_price_idr };
    });
  }
  function totalOf(txId) { return sum(linesOf(txId), function (l) { return l.subtotal; }); }
  function basketText(txId) {
    return linesOf(txId).map(function (l) { return l.qty > 1 ? l.name + " ×" + l.qty : l.name; }).join(", ");
  }
  function nextId(type) {
    var rule = { cashier: ["EMP-", 2, state.cashiers, "cashier_id"], customer: ["CUST-", 3, state.customers, "customer_id"], item: ["ITM-", 2, state.items, "item_id"] }[type];
    var max = 0;
    rule[2].forEach(function (r) {
      var n = parseInt(String(r[rule[3]]).slice(rule[0].length), 10);
      if (n > max) max = n;
    });
    var s = String(max + 1);
    while (s.length < rule[1]) s = "0" + s;
    return rule[0] + s;
  }
  function nextTxId() { return state.transactions.reduce(function (m, t) { return Math.max(m, t.transaction_id); }, 0) + 1; }

  function showNotice(msg, type) {
    var n = $("notice");
    n.textContent = msg;
    n.className = "notice " + (type || "");
    clearTimeout(noticeTimer);
    noticeTimer = setTimeout(function () { n.classList.add("hidden"); }, type === "error" ? 7000 : 4000);
  }

  // =====================================================================
  // Shared chart helpers
  // =====================================================================
  function pill(text, color) { return "<span class='pill " + (color || "") + "'>" + esc(text) + "</span>"; }

  // One series of bars scaled to the largest value; `hi` marks the highlighted row(s).
  function bars(rows, compact) {
    var max = Math.max.apply(null, rows.map(function (r) { return r.value; })) || 1;
    return "<div class='bars" + (compact ? " compact" : "") + "'>" + rows.map(function (r) {
      var w = r.value > 0 ? Math.max(1, r.value / max * 100).toFixed(1) : 0;
      return "<div class='bar" + (r.hi ? " hi" : "") + "'" + (r.tip ? " data-tip='" + esc(r.tip) + "'" : "") + ">" +
        "<span class='bar-label' title='" + esc(r.label) + "'>" + esc(r.label) + "</span>" +
        "<span class='bar-track'><span class='bar-fill' style='width:" + w + "%'></span></span>" +
        "<span class='bar-value'>" + esc(r.text) + "</span></div>";
    }).join("") + "</div>";
  }

  function dataTable(head, rows) {
    return "<details class='data'><summary>Show data</summary><table><thead><tr>" +
      head.map(function (h, i) { return "<th" + (i ? " class='num'" : "") + ">" + esc(h) + "</th>"; }).join("") +
      "</tr></thead><tbody>" + rows.map(function (r) {
        return "<tr>" + r.map(function (c, i) { return "<td" + (i ? " class='num'" : "") + ">" + esc(c) + "</td>"; }).join("") + "</tr>";
      }).join("") + "</tbody></table></details>";
  }

  function kpi(label, value, sub) {
    return "<div class='kpi'><div class='kpi-label'>" + esc(label) + "</div><div class='kpi-value'>" + esc(value) + "</div><div class='kpi-sub'>" + esc(sub) + "</div></div>";
  }

  // =====================================================================
  // Dashboard (live sample data)
  // =====================================================================
  function renderDashboard() {
    var txs = state.transactions;
    var revenue = 0, units = 0, multi = 0, itemAgg = {}, catAgg = {};
    txs.forEach(function (t) {
      var ls = linesOf(t.transaction_id);
      if (ls.length > 1) multi++;
      ls.forEach(function (l) {
        revenue += l.subtotal;
        units += l.qty;
        var a = itemAgg[l.name] || (itemAgg[l.name] = { name: l.name, units: 0, rev: 0 });
        a.units += l.qty; a.rev += l.subtotal;
        var c = catAgg[l.category] || (catAgg[l.category] = { name: l.category, units: 0, rev: 0 });
        c.units += l.qty; c.rev += l.subtotal;
      });
    });
    var n = txs.length;
    $("dash-kpis").innerHTML =
      kpi("Gross revenue", idr(revenue), int(n) + " recorded orders") +
      kpi("Items sold", int(units), "Across " + state.items.length + " menu items") +
      kpi("Average order", idr(n ? revenue / n : 0), (n ? pct(multi / n) : "0%") + " of orders have 2+ items") +
      kpi("Customers", int(state.customers.length), state.cashiers.length + " cashiers on staff");

    renderShiftChart();
    renderPaymentDonut();

    var recent = txs.slice().sort(byDateDesc).slice(0, 6);
    $("dash-recent").innerHTML =
      "<thead><tr><th>Order</th><th>Customer</th><th>Items</th><th>Payment</th><th class='num'>Total</th><th></th></tr></thead><tbody>" +
      (recent.length ? recent.map(function (t) {
        var cu = customer(t.customer_id);
        return "<tr><td><span class='strong'>#" + t.transaction_id + "</span><span class='sub'>" + esc(fmtDT(t.date_time)) + "</span></td>" +
          "<td>" + esc(cu ? cu.customer_name : t.customer_id) + "</td>" +
          "<td class='wrap'>" + esc(basketText(t.transaction_id)) + "</td>" +
          "<td>" + pill(t.payment_method, PAYMENT_PILL[t.payment_method]) + "</td>" +
          "<td class='num strong'>" + idr(totalOf(t.transaction_id)) + "</td>" +
          "<td><div class='row-actions'><button class='act' data-act='receipt' data-type='transaction' data-id='" + t.transaction_id + "' type='button'>Receipt</button></div></td></tr>";
      }).join("") : "<tr><td colspan='6' class='empty'>No orders recorded yet.</td></tr>") + "</tbody>";

    var items = Object.keys(itemAgg).map(function (k) { return itemAgg[k]; }).sort(function (a, b) { return b.units - a.units || b.rev - a.rev; }).slice(0, 6);
    $("dash-top-items").innerHTML = items.length ? bars(items.map(function (r, i) {
      return { label: r.name, value: r.units, text: int(r.units) + " sold", hi: i === 0, tip: r.name + "\n" + int(r.units) + " sold\n" + idr(r.rev) };
    }), true) : "<p class='sub'>No sales yet.</p>";

    var cats = Object.keys(catAgg).map(function (k) { return catAgg[k]; }).sort(function (a, b) { return b.rev - a.rev; });
    $("dash-categories").innerHTML = cats.length ? cats.map(function (c) {
      return "<div class='mini'><div class='mini-label'>" + esc(c.name) + "</div><div class='mini-value'>" + idr(c.rev) + "</div>" +
        "<div class='mini-sub'>" + int(c.units) + " sold · " + pct(revenue ? c.rev / revenue : 0) + " of revenue</div></div>";
    }).join("") : "<p class='sub'>No sales yet.</p>";
  }

  // Column chart: orders or revenue per shift (one series, busiest shift highlighted)
  function renderShiftChart() {
    var agg = {};
    SHIFTS.forEach(function (s) { agg[s.name] = { orders: 0, rev: 0 }; });
    state.transactions.forEach(function (t) {
      var a = agg[shiftOf(t.date_time)];
      a.orders++;
      a.rev += totalOf(t.transaction_id);
    });
    var byRev = shiftMeasure === "revenue";
    var val = function (s) { return byRev ? agg[s.name].rev : agg[s.name].orders; };
    var max = Math.max.apply(null, SHIFTS.map(val));
    var fmt = function (v) { return byRev ? (v >= 1e6 ? "Rp " + dec(v / 1e6, 2) + " jt" : "Rp " + int(v / 1000) + " rb") : int(v); };
    $("dash-shifts").innerHTML =
      "<div class='colchart'>" +
      SHIFTS.map(function (s) {
        var v = val(s), a = agg[s.name];
        var h = max ? (v / max * 100).toFixed(1) : 0;
        var tip = s.name + " (" + s.hours + ")\n" + int(a.orders) + " orders\n" + idr(a.rev) + " revenue" + (a.orders ? "\nAverage order " + idr(a.rev / a.orders) : "");
        return "<div class='col" + (v === max && v > 0 ? " hi" : "") + "' data-tip='" + esc(tip) + "'>" +
          "<span class='col-val' style='bottom:calc(" + h + "% + 6px)'>" + fmt(v) + "</span><span class='col-bar' style='height:" + h + "%'></span></div>";
      }).join("") + "</div>" +
      "<div class='col-x'>" + SHIFTS.map(function (s) { return "<span>" + s.name + "<small>" + s.hours + "</small></span>"; }).join("") + "</div>";
  }

  // Donut: share of orders by payment method, total in the centre, labelled legend beside it
  function renderPaymentDonut() {
    var counts = {}, n = state.transactions.length;
    PAYMENTS.forEach(function (p) { counts[p] = 0; });
    state.transactions.forEach(function (t) { counts[t.payment_method] = (counts[t.payment_method] || 0) + 1; });
    var methods = Object.keys(counts).filter(function (p) { return counts[p] > 0; });
    var gap = methods.length > 1 ? 0.8 : 0, start = 0;
    var arcs = methods.map(function (p) {
      var len = counts[p] / n * 100;
      var tip = p + "\n" + counts[p] + " orders (" + pct(counts[p] / n) + ")";
      var arc = "<circle class='seg-arc' cx='95' cy='95' r='70' pathLength='100' fill='none' stroke='" + (PAYMENT_COLOR[p] || "#8a7f73") + "' stroke-width='24'" +
        " stroke-dasharray='" + Math.max(0, len - gap).toFixed(2) + " " + (100 - Math.max(0, len - gap)).toFixed(2) + "'" +
        " stroke-dashoffset='" + (-start).toFixed(2) + "' transform='rotate(-90 95 95)' data-tip='" + esc(tip) + "'></circle>";
      start += len;
      return arc;
    }).join("");
    $("dash-payments").innerHTML = n ? "<div class='donut-wrap'>" +
      "<svg class='donut' viewBox='0 0 190 190' role='img' aria-label='Share of orders by payment method'>" +
      "<circle cx='95' cy='95' r='70' fill='none' stroke='#f3efe9' stroke-width='24'></circle>" + arcs +
      "<text class='donut-center-value' x='95' y='97' text-anchor='middle'>" + int(n) + "</text>" +
      "<text class='donut-center-label' x='95' y='116' text-anchor='middle'>orders</text></svg>" +
      "<ul class='legend'>" + PAYMENTS.filter(function (p) { return counts[p] !== undefined; }).map(function (p) {
        return "<li data-tip='" + esc(p + "\n" + counts[p] + " orders") + "'><span class='sw' style='background:" + (PAYMENT_COLOR[p] || "#8a7f73") + "'></span>" +
          "<span class='lg-name'>" + esc(p) + "</span><span class='lg-val'>" + pct(counts[p] / n, 0) + "<small>" + counts[p] + "</small></span></li>";
      }).join("") + "</ul></div>" : "<p class='sub'>No orders yet.</p>";
  }

  // =====================================================================
  // Business analysis (full season, from archive.js)
  // =====================================================================
  function findingCard(o) {
    return "<section class='card'><div class='finding'>" +
      "<div class='finding-text'><span class='finding-num'>Finding " + o.n + "</span><h3>" + o.title + "</h3>" +
      o.body.map(function (p) { return "<p>" + p + "</p>"; }).join("") +
      "<div class='reco'><b>Recommendation</b>" + o.action + "</div></div>" +
      "<div><p class='chart-title'>" + esc(o.chartTitle) + "</p>" + o.chart + "</div>" +
      "</div></section>";
  }

  function renderAnalysis() {
    var b = function (s) { return "<b>" + s + "</b>"; };
    var aov = A.revenue / A.orders;
    var period = fmtDate(A.period[0]) + " to " + fmtDate(A.period[1]);

    $("ba-chip").textContent = "Season data · " + int(A.orders) + " orders";
    $("ba-note").innerHTML = "<b>Data note:</b> figures come from all " + int(A.orders) + " orders in the UNF sheet (" + period + ", " + A.days +
      " trading days). Two typos were corrected: order #7 had \"7\" as its date and order #341 had \"CUST-017\" as the customer name.";

    var dow = A.dow.map(function (d, i) { return { i: i, orders: d[0], rev: d[1], days: d[2], opd: d[0] / d[2], rpd: d[1] / d[2], aov: d[1] / d[0] }; });
    var sat = dow[5], sun = dow[6], wk = dow.slice(0, 5);
    var wkOpd = sum(wk, function (d) { return d.orders; }) / sum(wk, function (d) { return d.days; });
    var wkAov = sum(wk, function (d) { return d.rev; }) / sum(wk, function (d) { return d.orders; });
    var cash = A.payments.filter(function (p) { return p[0] === "Cash"; })[0];

    $("ba-kpis").innerHTML =
      kpi("Gross revenue", jt(A.revenue), jt(A.revenue / A.days) + " per trading day") +
      kpi("Total orders", int(A.orders), int(A.orders / A.days) + " per trading day") +
      kpi("Average order", idr(aov), dec(A.units / A.orders, 2) + " items per order") +
      kpi("Orders with coffee", pct(A.coffeeOrders / A.orders), int(A.coffeeOrders) + " of " + int(A.orders) + " orders") +
      kpi("Single-item orders", pct(A.basket[0] / A.orders), int(A.basket[0]) + " orders, room to upsell") +
      kpi("Paid in cash", pct(cash[1] / A.orders), int(cash[1]) + " orders");

    var F = [];

    // 1. Coffee
    var coffee = A.items[0], second = A.items[1], third = A.items[2];
    F.push({
      title: "Coffee is in nearly half of all orders.",
      body: [
        "Coffee appears in " + b(int(A.coffeeOrders) + " of " + int(A.orders) + " orders (" + pct(A.coffeeOrders / A.orders) + ")") + ". It sold " +
          int(coffee[2]) + " cups, more than " + second[0] + " and " + third[0] + " combined (" + int(second[2] + third[2]) + ").",
        "Beverages bring in " + b(pct(A.categories[0][2] / A.revenue)) + " of revenue, ahead of " + A.categories[1][0] + " at " + pct(A.categories[1][2] / A.revenue) + "."
      ],
      action: "Treat coffee as the core product: keep beans and milk stocked before peak hours, and test any coffee price change carefully since it affects half of all orders.",
      chartTitle: "Units sold, top 8 of " + A.itemCount + " menu items",
      chart: bars(A.items.slice(0, 8).map(function (r) {
        return { label: r[0], value: r[2], text: int(r[2]), hi: r === coffee, tip: r[0] + " · " + r[1] + "\n" + int(r[2]) + " units\n" + jt(r[3]) + " revenue" };
      })) + dataTable(["Item", "Units", "Revenue (Rp)"], A.items.map(function (r) { return [r[0], int(r[2]), int(r[3])]; }))
    });

    // 2. Bundles
    var pairs = A.pairs.slice(0, 6);
    F.push({
      title: pairs[0][0] + " and " + pairs[0][1].toLowerCase() + " are already a bundle, just not a priced one.",
      body: [
        "The two are bought together in " + b(int(pairs[0][2]) + " orders") + ", far more than any other pair. Coffee is part of each of the top " +
          pairs.filter(function (p) { return p[0] === "Coffee" || p[1] === "Coffee"; }).length + " pairs.",
        b(pct(A.basket[0] / A.orders)) + " of orders contain a single item, so there is room to grow the average basket of " + dec(A.units / A.orders, 2) + " items."
      ],
      action: "Offer a " + pairs[0][0] + " + " + pairs[0][1] + " set at a small discount, and have cashiers suggest a pastry with every coffee-only order.",
      chartTitle: "Orders containing both items",
      chart: bars(pairs.map(function (p, i) {
        return { label: p[0] + " + " + p[1], value: p[2], text: int(p[2]), hi: i === 0, tip: p[0] + " + " + p[1] + "\nbought together in " + int(p[2]) + " orders" };
      })) + dataTable(["Items per order", "Orders", "Share"], ["1 item", "2 items", "3 items", "4+ items"].map(function (l, i) {
        return [l, int(A.basket[i]), pct(A.basket[i] / A.orders)];
      }))
    });

    // 3. Saturday
    F.push({
      title: "Saturday is the busiest day by a wide margin. Sunday is not.",
      body: [
        "A Saturday brings " + b(dec(sat.opd, 0) + " orders and " + jt(sat.rpd)) + " on average, " + b(pct(sat.opd / wkOpd - 1, 0) + " more orders") +
          " than a weekday (" + dec(wkOpd, 0) + "). Grouping Saturday and Sunday as \"weekend\" hides this: Sunday sees " + dec(sun.opd, 0) + " orders, no more than a weekday.",
        "Sunday customers do spend more per visit: " + idr(sun.aov) + " per order against " + idr(wkAov) + " on weekdays."
      ],
      action: "Schedule an extra cashier and more baked stock on Saturday. On Sunday the opportunity is bigger baskets, not more traffic, so it suits set menus.",
      chartTitle: "Average orders per trading day",
      chart: bars(dow.map(function (d) {
        return { label: DOW_LONG[d.i], value: d.opd, text: dec(d.opd, 1), hi: d === sat, tip: DOW_LONG[d.i] + " (" + d.days + " days)\n" + dec(d.opd, 1) + " orders per day\n" + jt(d.rpd, 2) + " per day\nAverage order " + idr(d.aov) };
      })) + dataTable(["Day", "Days", "Orders", "Orders per day", "Avg order (Rp)"], dow.map(function (d) {
        return [DOW_LONG[d.i], d.days, int(d.orders), dec(d.opd, 1), int(d.aov)];
      }))
    });

    // 4. Hours heatmap
    var hourIdx = [], outside = 0, total = 0, core = 0, late = 0;
    A.hours.forEach(function (h, i) { if (h >= 7) hourIdx.push(i); });
    A.heat.forEach(function (row, d) {
      row.forEach(function (v, i) {
        var c = v * A.heatDays[d], h = A.hours[i];
        total += c;
        if (h < 7) outside += c;
        if (h >= 9 && h < 16) core += c;
        if (h >= 17) late += c;
      });
    });
    var maxHeat = 0, peakDow = 0, peakHour = 0;
    A.heat.forEach(function (row, d) {
      hourIdx.forEach(function (i) { if (row[i] > maxHeat) { maxHeat = row[i]; peakDow = d; peakHour = A.hours[i]; } });
    });
    var hh = function (h) { return (h < 10 ? "0" : "") + h + ":00"; };
    var heat = "<div class='heat' style='--cols:" + hourIdx.length + "' role='img' aria-label='Average orders per hour by day of week'><span></span>" +
      hourIdx.map(function (i) { var h = A.hours[i]; return "<span class='heat-col'>" + (h % 3 === 0 ? h : "") + "</span>"; }).join("");
    A.heat.forEach(function (row, d) {
      heat += "<span class='heat-row'>" + DOW[d] + "</span>" + hourIdx.map(function (i) {
        var v = row[i], h = A.hours[i];
        var bg = v > 0 ? "color-mix(in oklab, var(--accent) " + (6 + 94 * v / maxHeat).toFixed(0) + "%, #f3efe9)" : "#f3efe9";
        return "<span class='heat-cell' style='background:" + bg + "' data-tip='" + DOW_LONG[d] + " " + hh(h) + " to " + hh(h + 1) + "\n" + dec(v, 1) + " orders on average'></span>";
      }).join("");
    });
    heat += "</div><div class='heat-legend'><span>0</span><span class='ramp'></span><span>" + dec(maxHeat, 1) + " orders per hour</span></div>" +
      (outside > 0.5 ? "<p class='footnote'>" + int(outside) + " order recorded before 07:00 is not shown.</p>" : "");
    F.push({
      title: "Almost all trade happens between 09:00 and 16:00.",
      body: [
        b(pct(core / total)) + " of orders arrive in those seven hours. After 17:00 the café takes only " + b(pct(late / total)) + " of its orders, every day of the week.",
        "The busiest single hour is " + DOW_LONG[peakDow] + " " + hh(peakHour) + " to " + hh(peakHour + 1) + ", with " + dec(maxHeat, 1) + " orders on average."
      ],
      action: "Either shorten evening opening hours to save staff cost, or test an after-work offer (for example discounted pastries after 17:00). Measure for a month before deciding.",
      chartTitle: "Average orders per hour, by day of week",
      chart: heat
    });

    // 5. Membership
    var tiers = A.tiers.map(function (t) { return { tier: t[0], customers: t[1], orders: t[2], rev: t[3], aov: t[3] / t[2], opc: t[2] / t[1] }; });
    var aovs = tiers.map(function (t) { return t.aov; });
    F.push({
      title: "Gold members spend no more than Regular customers.",
      body: [
        "Average order value is " + tiers.map(function (t) { return b(idr(t.aov)) + " for " + t.tier; }).join(", ").replace(/, ([^,]*)$/, " and $1") +
          ". The gap between the highest and lowest tier is only " + idr(Math.max.apply(null, aovs) - Math.min.apply(null, aovs)) + ".",
        "Visit frequency is flat too, at about " + int(sum(tiers, function (t) { return t.opc; }) / tiers.length) + " orders per customer in every tier. Right now the tier label has no visible effect on behaviour."
      ],
      action: "Let customers earn tiers by spending (for example Gold above a monthly threshold) and give a reason to buy more, such as a free pastry after every ten coffees.",
      chartTitle: "Average order value by membership tier (Rp)",
      chart: bars(tiers.map(function (t) {
        return { label: t.tier, value: t.aov, text: int(t.aov), tip: t.tier + "\n" + t.customers + " customers · " + int(t.orders) + " orders\nAverage order " + idr(t.aov) };
      })) + dataTable(["Tier", "Customers", "Orders", "Orders per customer", "Avg order (Rp)"], tiers.map(function (t) {
        return [t.tier, t.customers, int(t.orders), dec(t.opc, 1), int(t.aov)];
      }))
    });

    // 6. Cashiers
    var cs = A.cashiers.map(function (c) { return { id: c[0], name: c[1], orders: c[2], rev: c[3], aov: c[3] / c[2] }; }).sort(function (a, c) { return c.aov - a.aov; });
    var main4 = cs.filter(function (c) { return c.orders / A.orders > 0.1; });
    var minor = cs.filter(function (c) { return main4.indexOf(c) < 0; });
    var hi2 = main4.slice(0, 2), lo2 = main4.slice(-2);
    var first = function (s) { return s.split(" ")[0]; };
    var uplift = sum(lo2, function (c) { return (hi2[1].aov - c.aov) * c.orders; });
    F.push({
      title: "Order value depends on who is at the till.",
      body: [
        first(hi2[0].name) + " and " + first(hi2[1].name) + " average " + b(idr(hi2[0].aov) + " and " + idr(hi2[1].aov)) + " per order, while " +
          first(lo2[0].name) + " and " + first(lo2[1].name) + " average " + b(idr(lo2[0].aov) + " and " + idr(lo2[1].aov)) + ". These four handle " +
          pct(sum(main4, function (c) { return c.orders; }) / A.orders, 0) + " of all orders.",
        "If " + first(lo2[0].name) + " and " + first(lo2[1].name) + " had matched " + first(hi2[1].name) + "'s average, the season would have brought in about " + b(jt(uplift, 0)) + " more."
      ],
      action: "First check whether the gap comes from shift timing (for example who works Saturdays). If it is upselling, have the top two share what they say at the counter.",
      chartTitle: "Average order value by cashier (Rp)",
      chart: bars(main4.map(function (c) {
        return { label: c.name, value: c.aov, text: int(c.aov), hi: hi2.indexOf(c) >= 0, tip: c.id + " · " + c.name + "\n" + int(c.orders) + " orders · " + jt(c.rev) + "\nAverage order " + idr(c.aov) };
      })) + (minor.length ? "<p class='footnote'>Not shown: " + minor.map(function (c) { return c.name; }).join(" and ") + ", who handled " +
        pct(sum(minor, function (c) { return c.orders; }) / A.orders) + " of orders.</p>" : "") +
        dataTable(["Cashier", "Orders", "Revenue (Rp)", "Avg order (Rp)"], cs.map(function (c) { return [c.id + " · " + c.name, int(c.orders), int(c.rev), int(c.aov)]; }))
    });

    // 7. Payments
    F.push({
      title: "Cash still pays for " + pct(cash[1] / A.orders, 0) + " of orders.",
      body: [
        "Cash is the most common method with " + b(int(cash[1]) + " orders") + ". Cards and e-wallets together cover the other " + pct(1 - cash[1] / A.orders, 0) + ".",
        "At the Saturday peak, every cash payment means counting change while the queue grows."
      ],
      action: "Promote QRIS or e-wallet at the till (a small cashback or stamp-card bonus) to speed up the queue at peak hours and reduce cash handling at closing.",
      chartTitle: "Orders by payment method",
      chart: bars(A.payments.map(function (p) {
        return { label: p[0], value: p[1], text: pct(p[1] / A.orders), hi: p === cash, tip: p[0] + "\n" + int(p[1]) + " orders\n" + jt(p[2]) + " revenue" };
      }))
    });

    // Monthly trend card
    var months = A.months.map(function (m) {
      var ym = m[0].split("-");
      return { label: MONTHS[+ym[1] - 1] + " " + ym[0], orders: m[1], rev: m[2], days: m[3], perDay: m[2] / m[3], partial: m[3] < 20 };
    });
    var trend = "<section class='card'><div class='card-head'><div><h3>Revenue per trading day, by month</h3>" +
      "<p>October (2 days) and April (9 days) are partial months, so revenue is compared per trading day.</p></div></div>" +
      bars(months.map(function (m) {
        return { label: m.label + (m.partial ? " (partial)" : ""), value: m.perDay, text: jt(m.perDay, 2), tip: m.label + "\n" + jt(m.rev) + " over " + m.days + " trading days\n" + int(m.orders) + " orders" };
      })) + "</section>";

    $("ba-findings").innerHTML = trend + F.map(function (f, i) { f.n = i + 1; return findingCard(f); }).join("");

    var reqs = [
      ["Coffee drives half of all orders", "See which items sell and how much they earn", "Top menu items on the Dashboard, units and revenue per item on Menu"],
      ["Popular items are bought together", "Record several items in one order", "Multi-item order builder, one row per item in transaction_details"],
      ["Demand peaks on Saturday, 09:00 to 16:00", "Filter orders by time of day", "Shift filter on Orders, shift derived from date_time"],
      ["Membership tiers do not change spending", "Track spending per customer and tier", "Tier filter, order count and total spend on Customers"],
      ["Order value differs between cashiers", "Compare cashier performance", "Orders, sales and average order per cashier on Cashiers"],
      ["Cash is still the main payment method", "Record and filter payment methods", "Payment filter and payment badges on Orders"],
      ["The source sheet had typos and repeated data", "Keep data consistent and prevent orphan records", "3NF tables, ID format checks, delete protection for used items, customers and cashiers"]
    ];
    $("ba-reqs").innerHTML = "<thead><tr><th>Problem to address</th><th>Requirement</th><th>Web feature</th></tr></thead><tbody>" +
      reqs.map(function (r) { return "<tr><td>" + esc(r[0]) + "</td><td>" + esc(r[1]) + "</td><td>" + esc(r[2]) + "</td></tr>"; }).join("") + "</tbody>";
  }

  // =====================================================================
  // Records pages
  // =====================================================================
  function fillSelect(id, options, allLabel) {
    var sel = $(id), cur = sel.value;
    sel.innerHTML = "<option value=''>" + esc(allLabel) + "</option>" + options.map(function (o) {
      return "<option value='" + esc(o.value) + "'>" + esc(o.label) + "</option>";
    }).join("");
    if (options.some(function (o) { return o.value === cur; })) sel.value = cur;
  }
  function actions(type, id, withReceipt) {
    var a = function (act, label, cls) {
      return "<button class='act" + (cls ? " " + cls : "") + "' data-act='" + act + "' data-type='" + type + "' data-id='" + esc(id) + "' type='button'>" + label + "</button>";
    };
    return "<div class='row-actions'>" + (withReceipt ? a("receipt", "Receipt") : "") + a("edit", "Edit") + a("delete", "Delete", "danger") + "</div>";
  }
  function byDateDesc(a, b) { return a.date_time < b.date_time ? 1 : a.date_time > b.date_time ? -1 : b.transaction_id - a.transaction_id; }

  function renderTransactions() {
    var pays = PAYMENTS.slice();
    state.transactions.forEach(function (t) { if (pays.indexOf(t.payment_method) < 0) pays.push(t.payment_method); });
    fillSelect("tx-payment-filter", pays.map(function (p) { return { value: p, label: p }; }), "All payments");
    fillSelect("tx-cashier-filter", state.cashiers.map(function (c) { return { value: c.cashier_id, label: c.cashier_name }; }), "All cashiers");

    var q = $("tx-search").value.trim().toLowerCase();
    var fp = $("tx-payment-filter").value, fc = $("tx-cashier-filter").value, fs = $("tx-shift-filter").value;
    var rows = state.transactions.filter(function (t) {
      if (fp && t.payment_method !== fp) return false;
      if (fc && t.cashier_id !== fc) return false;
      if (fs && shiftOf(t.date_time) !== fs) return false;
      if (q) {
        var cu = customer(t.customer_id) || {}, ca = cashier(t.cashier_id) || {};
        var hay = [String(t.transaction_id), t.customer_id, cu.customer_name, t.cashier_id, ca.cashier_name, basketText(t.transaction_id)].join(" ").toLowerCase();
        if (hay.indexOf(q) < 0) return false;
      }
      return true;
    }).sort(byDateDesc);

    var rev = sum(rows, function (t) { return totalOf(t.transaction_id); });
    $("tx-summary").textContent = "Showing " + rows.length + " of " + state.transactions.length + " orders · " + idr(rev);

    $("tx-table").innerHTML =
      "<thead><tr><th>Order</th><th>Customer</th><th>Cashier</th><th>Items</th><th>Payment</th><th class='num'>Total</th><th></th></tr></thead><tbody>" +
      (rows.length ? rows.map(function (t) {
        var cu = customer(t.customer_id), ca = cashier(t.cashier_id);
        return "<tr>" +
          "<td><span class='strong'>#" + t.transaction_id + "</span><span class='sub'>" + esc(fmtDT(t.date_time)) + " · " + shiftOf(t.date_time) + "</span></td>" +
          "<td>" + esc(cu ? cu.customer_name : t.customer_id) + "<span class='sub'>" + (cu ? esc(cu.membership_tier) + " member" : "") + "</span></td>" +
          "<td>" + esc(ca ? ca.cashier_name : t.cashier_id) + "</td>" +
          "<td class='wrap'>" + esc(basketText(t.transaction_id)) + "</td>" +
          "<td>" + pill(t.payment_method, PAYMENT_PILL[t.payment_method]) + "</td>" +
          "<td class='num strong'>" + idr(totalOf(t.transaction_id)) + "</td>" +
          "<td>" + actions("transaction", t.transaction_id, true) + "</td>" +
          "</tr>";
      }).join("") : "<tr><td colspan='7' class='empty'>No orders match these filters.</td></tr>") + "</tbody>";
  }

  function itemSales() {
    var m = {};
    state.transaction_details.forEach(function (d) {
      var it = item(d.item_id); if (!it) return;
      var a = m[d.item_id] || (m[d.item_id] = { units: 0, rev: 0 });
      a.units += d.quantity;
      a.rev += d.quantity * it.unit_price_idr;
    });
    return m;
  }

  function renderItems() {
    var cats = [];
    state.items.forEach(function (i) { if (cats.indexOf(i.category) < 0) cats.push(i.category); });
    cats.sort();
    fillSelect("item-category-filter", cats.map(function (c) { return { value: c, label: c }; }), "All categories");
    var q = $("item-search").value.trim().toLowerCase(), fc = $("item-category-filter").value;
    var sales = itemSales();
    var rows = state.items.filter(function (i) {
      if (fc && i.category !== fc) return false;
      return !q || (i.item_id + " " + i.item_name + " " + i.category).toLowerCase().indexOf(q) >= 0;
    });
    $("item-table").innerHTML =
      "<thead><tr><th>ID</th><th>Item</th><th>Category</th><th class='num'>Price</th><th class='num'>Sold</th><th class='num'>Revenue</th><th></th></tr></thead><tbody>" +
      (rows.length ? rows.map(function (i) {
        var s = sales[i.item_id] || { units: 0, rev: 0 };
        return "<tr><td class='strong'>" + esc(i.item_id) + "</td><td>" + esc(i.item_name) + "</td>" +
          "<td>" + pill(i.category, "brown") + "</td>" +
          "<td class='num'>" + idr(i.unit_price_idr) + "</td><td class='num'>" + int(s.units) + "</td><td class='num strong'>" + idr(s.rev) + "</td>" +
          "<td>" + actions("item", i.item_id) + "</td></tr>";
      }).join("") : "<tr><td colspan='7' class='empty'>No menu items found.</td></tr>") + "</tbody>";
  }

  function renderCustomers() {
    var q = $("customer-search").value.trim().toLowerCase(), ft = $("customer-tier-filter").value;
    var agg = {};
    state.transactions.forEach(function (t) {
      var a = agg[t.customer_id] || (agg[t.customer_id] = { orders: 0, spend: 0 });
      a.orders++;
      a.spend += totalOf(t.transaction_id);
    });
    var rows = state.customers.filter(function (c) {
      if (ft && c.membership_tier !== ft) return false;
      return !q || (c.customer_id + " " + c.customer_name + " " + c.customer_phone).toLowerCase().indexOf(q) >= 0;
    });
    $("customer-table").innerHTML =
      "<thead><tr><th>ID</th><th>Name</th><th>Phone</th><th>Tier</th><th class='num'>Orders</th><th class='num'>Total spend</th><th></th></tr></thead><tbody>" +
      (rows.length ? rows.map(function (c) {
        var a = agg[c.customer_id] || { orders: 0, spend: 0 };
        return "<tr><td class='strong'>" + esc(c.customer_id) + "</td><td>" + esc(c.customer_name) + "</td><td>" + esc(c.customer_phone) + "</td>" +
          "<td>" + pill(c.membership_tier, TIER_PILL[c.membership_tier]) + "</td>" +
          "<td class='num'>" + a.orders + "</td><td class='num strong'>" + idr(a.spend) + "</td>" +
          "<td>" + actions("customer", c.customer_id) + "</td></tr>";
      }).join("") : "<tr><td colspan='7' class='empty'>No customers found.</td></tr>") + "</tbody>";
  }

  function renderCashiers() {
    var q = $("cashier-search").value.trim().toLowerCase();
    var agg = {};
    state.transactions.forEach(function (t) {
      var a = agg[t.cashier_id] || (agg[t.cashier_id] = { orders: 0, sales: 0 });
      a.orders++;
      a.sales += totalOf(t.transaction_id);
    });
    var rows = state.cashiers.filter(function (c) {
      return !q || (c.cashier_id + " " + c.cashier_name).toLowerCase().indexOf(q) >= 0;
    });
    $("cashier-table").innerHTML =
      "<thead><tr><th>ID</th><th>Name</th><th class='num'>Orders</th><th class='num'>Total sales</th><th class='num'>Avg. order</th><th></th></tr></thead><tbody>" +
      (rows.length ? rows.map(function (c) {
        var a = agg[c.cashier_id] || { orders: 0, sales: 0 };
        return "<tr><td class='strong'>" + esc(c.cashier_id) + "</td><td>" + esc(c.cashier_name) + "</td>" +
          "<td class='num'>" + a.orders + "</td><td class='num strong'>" + idr(a.sales) + "</td>" +
          "<td class='num'>" + (a.orders ? idr(a.sales / a.orders) : "Rp 0") + "</td>" +
          "<td>" + actions("cashier", c.cashier_id) + "</td></tr>";
      }).join("") : "<tr><td colspan='6' class='empty'>No cashiers found.</td></tr>") + "</tbody>";
  }

  var RENDERERS = {
    dashboard: renderDashboard,
    transactions: renderTransactions,
    items: renderItems,
    customers: renderCustomers,
    cashiers: renderCashiers,
    analysis: renderAnalysis
  };

  function showPage(p) {
    var changed = p !== currentPage;
    currentPage = p;
    var isBA = p === "analysis";
    PAGES.forEach(function (k) { $("page-" + k).classList.toggle("hidden", k !== p); });
    document.querySelectorAll(".nav-item").forEach(function (a) { a.classList.toggle("active", a.dataset.page === p); });
    $("page-title").textContent = PAGE_TITLES[p];
    document.title = PAGE_TITLES[p] + " · ohMyCafe";

    var btn = $("btn-analysis");
    btn.href = isBA ? "#dashboard" : "#analysis";
    btn.className = "btn " + (isBA ? "btn-accent" : "btn-secondary");
    btn.querySelector("span").textContent = isBA ? "Back to Dashboard" : "Business Analysis";

    $("info-banner").textContent = isBA
      ? "Analysis mode: figures use all " + int(A.orders) + " orders from the spreadsheet and do not change when you edit records."
      : "Demo mode: " + state.transactions.length + " sample orders from the 3NF sheet. Changes are saved in this browser only; use Reset data to start over.";
    $("foot-note").textContent = isBA ? "Season data from the group spreadsheet (UNF sheet)" : "Sample records from the 3NF sheet";

    RENDERERS[p]();
    if (changed) window.scrollTo(0, 0);
  }
  function route() {
    var key = location.hash.replace("#", "");
    showPage(ROUTES[key] || "dashboard");
  }
  function rerender() { showPage(currentPage); }

  // ---------- Tooltip ----------
  function bindTooltip() {
    var tip = $("tip");
    document.addEventListener("mousemove", function (ev) {
      var el = ev.target.closest && ev.target.closest("[data-tip]");
      if (!el) { tip.classList.add("hidden"); return; }
      tip.textContent = el.dataset.tip;
      tip.classList.remove("hidden");
      var x = ev.clientX + 14, y = ev.clientY + 14;
      var r = tip.getBoundingClientRect();
      if (x + r.width > window.innerWidth - 8) x = ev.clientX - r.width - 14;
      if (y + r.height > window.innerHeight - 8) y = ev.clientY - r.height - 14;
      tip.style.left = x + "px";
      tip.style.top = y + "px";
    });
    document.addEventListener("scroll", function () { tip.classList.add("hidden"); }, true);
  }

  // ---------- Receipt ----------
  function openReceipt(txId) {
    var t = tx(txId); if (!t) return;
    var cu = customer(t.customer_id), ca = cashier(t.cashier_id), ls = linesOf(txId);
    $("receipt-body").innerHTML =
      "<div class='receipt'><div class='receipt-head'><div class='r-brand'>ohMyCafe</div><div class='r-sub'>Bakery &amp; Café</div></div>" +
      "<hr class='r-divider'>" +
      "<dl class='r-meta'>" +
      "<dt>Order</dt><dd>#" + t.transaction_id + "</dd>" +
      "<dt>Date</dt><dd>" + esc(fmtDT(t.date_time)) + "</dd>" +
      "<dt>Shift</dt><dd>" + esc(shiftOf(t.date_time) + ", " + dayTypeOf(t.date_time).toLowerCase()) + "</dd>" +
      "<dt>Customer</dt><dd>" + esc(cu ? cu.customer_name : t.customer_id) + "</dd>" +
      "<dt>Cashier</dt><dd>" + esc(ca ? ca.cashier_name : t.cashier_id) + "</dd>" +
      "<dt>Payment</dt><dd>" + esc(t.payment_method) + "</dd>" +
      "</dl><hr class='r-divider'>" +
      "<table class='r-items'><thead><tr><th>Item</th><th>Qty</th><th>Amount</th></tr></thead><tbody>" +
      ls.map(function (l) {
        return "<tr><td>" + esc(l.name) + "</td><td>" + l.qty + "</td><td>" + int(l.subtotal) + "</td></tr>";
      }).join("") + "</tbody></table>" +
      "<hr class='r-divider'><div class='r-total'><span>Total</span><span>" + idr(totalOf(txId)) + "</span></div>" +
      "<div class='receipt-foot'>Thank you, see you again</div></div>" +
      "<div class='receipt-actions'><button class='btn btn-secondary' data-r='close' type='button'>Close</button>" +
      "<button class='btn btn-primary' data-r='edit' data-id='" + txId + "' type='button'>Edit order</button></div>";
    $("receipt-modal").showModal();
  }

  // ---------- Forms ----------
  function field(label, inner, cls, hint) {
    return "<div class='field " + (cls || "") + "'><label>" + esc(label) + "</label>" + inner + (hint ? "<span class='hint'>" + esc(hint) + "</span>" : "") + "</div>";
  }
  function inputHtml(name, value, opts) {
    opts = opts || {};
    return "<input class='input' name='" + name + "' value='" + esc(value) + "'" +
      (opts.type ? " type='" + opts.type + "'" : "") +
      (opts.readonly ? " readonly" : "") +
      (opts.min != null ? " min='" + opts.min + "'" : "") +
      (opts.step ? " step='" + opts.step + "'" : "") +
      (opts.list ? " list='" + opts.list + "'" : "") +
      (opts.placeholder ? " placeholder='" + esc(opts.placeholder) + "'" : "") + ">";
  }
  function selectHtml(name, options, value) {
    return "<select class='input' name='" + name + "'>" + options.map(function (o) {
      return "<option value='" + esc(o.value) + "'" + (o.value === value ? " selected" : "") + ">" + esc(o.label) + "</option>";
    }).join("") + "</select>";
  }

  function lineRowHtml(itemId, qty) {
    var opts = state.items.map(function (i) {
      return "<option value='" + esc(i.item_id) + "' data-price='" + i.unit_price_idr + "'" + (i.item_id === itemId ? " selected" : "") + ">" +
        esc(i.item_name + " · " + idr(i.unit_price_idr)) + "</option>";
    }).join("");
    return "<div class='line-row'>" +
      "<select class='input' data-line='item' aria-label='Item'>" + opts + "</select>" +
      "<input class='input' data-line='qty' type='number' min='1' step='1' value='" + qty + "' aria-label='Quantity'>" +
      "<span class='line-sub' data-line='sub'>Rp 0</span>" +
      "<button class='icon-btn danger' type='button' data-line='remove' aria-label='Remove item'>" + REMOVE_ICON + "</button>" +
      "</div>";
  }

  function updateOrderSaveState() {
    if (!formCtx || formCtx.type !== "transaction") { $("modal-save").disabled = false; return; }
    var rows = document.querySelectorAll("#line-rows .line-row");
    var emptyEl = $("lines-empty");
    if (emptyEl) emptyEl.classList.toggle("hidden", rows.length > 0);
    var valid = rows.length > 0;
    rows.forEach(function (row) {
      var q = Number(row.querySelector("[data-line=qty]").value);
      if (!(q >= 1) || q !== Math.floor(q)) valid = false;
    });
    $("modal-save").disabled = !valid;
  }

  function recalcLines() {
    var total = 0;
    document.querySelectorAll("#line-rows .line-row").forEach(function (row) {
      var sel = row.querySelector("[data-line=item]");
      var q = parseInt(row.querySelector("[data-line=qty]").value, 10);
      var price = sel.options[sel.selectedIndex] ? +sel.options[sel.selectedIndex].dataset.price : 0;
      var sub = (q > 0 ? q : 0) * price;
      row.querySelector("[data-line=sub]").textContent = idr(sub);
      total += sub;
    });
    var el = $("lines-total");
    if (el) el.textContent = idr(total);
    updateOrderSaveState();
  }

  function openForm(type, id) {
    var editing = id != null;
    var rec = null, fieldsHtml = "";
    formCtx = { type: type, id: id, editing: editing };
    $("modal-error").classList.add("hidden");
    $("modal-save").disabled = false;

    if (type === "item") {
      rec = editing ? item(id) : { item_id: nextId("item"), item_name: "", category: "", unit_price_idr: "" };
      var cats = [];
      state.items.forEach(function (i) { if (cats.indexOf(i.category) < 0) cats.push(i.category); });
      fieldsHtml =
        field("Item ID", inputHtml("item_id", rec.item_id, { readonly: editing }), "", editing ? "" : "Format ITM-XX, e.g. " + ID_RULES.item.label) +
        field("Item name", inputHtml("item_name", rec.item_name, { placeholder: "e.g. Croissant" })) +
        field("Category", inputHtml("category", rec.category, { list: "cat-list", placeholder: "e.g. Bakery & Pastry" })) +
        "<datalist id='cat-list'>" + cats.map(function (c) { return "<option value='" + esc(c) + "'>"; }).join("") + "</datalist>" +
        field("Price (Rp)", inputHtml("unit_price_idr", rec.unit_price_idr, { type: "number", min: 0, step: 500 }));
    } else if (type === "customer") {
      rec = editing ? customer(id) : { customer_id: nextId("customer"), customer_name: "", customer_phone: "", membership_tier: "Regular" };
      fieldsHtml =
        field("Customer ID", inputHtml("customer_id", rec.customer_id, { readonly: editing }), "", editing ? "" : "Format CUST-XXX, e.g. " + ID_RULES.customer.label) +
        field("Full name", inputHtml("customer_name", rec.customer_name)) +
        field("Phone", inputHtml("customer_phone", rec.customer_phone, { placeholder: "08xx-xxxx-xxxx" })) +
        field("Membership tier", selectHtml("membership_tier", TIERS.map(function (t) { return { value: t, label: t }; }), rec.membership_tier));
    } else if (type === "cashier") {
      rec = editing ? cashier(id) : { cashier_id: nextId("cashier"), cashier_name: "" };
      fieldsHtml =
        field("Cashier ID", inputHtml("cashier_id", rec.cashier_id, { readonly: editing }), "", editing ? "" : "Format EMP-XX, e.g. " + ID_RULES.cashier.label) +
        field("Full name", inputHtml("cashier_name", rec.cashier_name));
    } else if (type === "transaction") {
      if (!state.customers.length || !state.cashiers.length || !state.items.length) {
        showNotice("Add at least one customer, cashier and menu item first.", "error");
        return;
      }
      rec = editing ? tx(id) : {
        transaction_id: nextTxId(),
        date_time: nowDT().replace("T", " "),
        customer_id: state.customers[0].customer_id,
        cashier_id: state.cashiers[0].cashier_id,
        payment_method: "Cash"
      };
      var pays = PAYMENTS.slice();
      if (pays.indexOf(rec.payment_method) < 0) pays.push(rec.payment_method);
      var ls = editing
        ? state.transaction_details.filter(function (d) { return d.transaction_id === id; })
        : [{ item_id: state.items[0].item_id, quantity: 1 }];

      fieldsHtml =
        field("Order number", inputHtml("transaction_id", rec.transaction_id, { type: "number", min: 1, step: 1, readonly: editing })) +
        field("Date & time", inputHtml("date_time", toInputDT(rec.date_time), { type: "datetime-local" })) +
        field("Customer", selectHtml("customer_id", state.customers.map(function (c) { return { value: c.customer_id, label: c.customer_name + " (" + c.customer_id + ")" }; }), rec.customer_id)) +
        field("Cashier", selectHtml("cashier_id", state.cashiers.map(function (c) { return { value: c.cashier_id, label: c.cashier_name + " (" + c.cashier_id + ")" }; }), rec.cashier_id)) +
        field("Payment method", selectHtml("payment_method", pays.map(function (p) { return { value: p, label: p }; }), rec.payment_method), "full") +
        "<div class='lines'>" +
          "<div class='lines-head'><span>Items</span><button class='btn btn-secondary btn-sm' type='button' id='add-line'>Add item</button></div>" +
          "<div id='line-rows'>" + ls.map(function (d) { return lineRowHtml(d.item_id, d.quantity); }).join("") + "</div>" +
          "<div id='lines-empty' class='lines-empty hidden'>No items yet. Use <strong>Add item</strong> above.</div>" +
          "<div class='lines-total'><span>Total</span><span id='lines-total'>Rp 0</span></div>" +
        "</div>";
    }

    $("modal-title").textContent = (editing ? "Edit " : "New ") + ({ item: "menu item", customer: "customer", cashier: "cashier", transaction: "order" })[type];
    $("modal-body").innerHTML = "<div class='form-grid'>" + fieldsHtml + "</div>";
    $("modal-body").scrollTop = 0;
    if (type === "transaction") recalcLines();
    $("modal").showModal();
  }

  function formError(msg) {
    var e = $("modal-error");
    e.textContent = msg;
    e.classList.remove("hidden");
  }

  function submitForm(ev) {
    ev.preventDefault();
    if (!formCtx) return;
    var f = $("modal-form");
    var v = function (n) { var el = f.elements[n]; return el ? el.value.trim() : ""; };
    var t = formCtx.type, editing = formCtx.editing;

    if (t === "item") {
      var iid = v("item_id").toUpperCase();
      if (!ID_RULES.item.re.test(iid)) return formError("Use the format ITM-XX, e.g. " + ID_RULES.item.label + ".");
      if (!editing && item(iid)) return formError("Item ID " + iid + " is already in use.");
      if (!v("item_name")) return formError("Item name is required.");
      if (!v("category")) return formError("Category is required.");
      var price = Number(v("unit_price_idr"));
      if (v("unit_price_idr") === "" || !isFinite(price) || price < 0) return formError("Enter a valid price (0 or more).");
      var rec = { item_id: iid, item_name: v("item_name"), category: v("category"), unit_price_idr: Math.round(price) };
      if (editing) state.items[state.items.findIndex(function (x) { return x.item_id === iid; })] = rec;
      else state.items.push(rec);
    } else if (t === "customer") {
      var cid = v("customer_id").toUpperCase();
      if (!ID_RULES.customer.re.test(cid)) return formError("Use the format CUST-XXX, e.g. " + ID_RULES.customer.label + ".");
      if (!editing && customer(cid)) return formError("Customer ID " + cid + " is already in use.");
      if (!v("customer_name")) return formError("Customer name is required.");
      var crec = { customer_id: cid, customer_name: v("customer_name"), customer_phone: v("customer_phone"), membership_tier: v("membership_tier") };
      if (editing) state.customers[state.customers.findIndex(function (x) { return x.customer_id === cid; })] = crec;
      else state.customers.push(crec);
    } else if (t === "cashier") {
      var eid = v("cashier_id").toUpperCase();
      if (!ID_RULES.cashier.re.test(eid)) return formError("Use the format EMP-XX, e.g. " + ID_RULES.cashier.label + ".");
      if (!editing && cashier(eid)) return formError("Cashier ID " + eid + " is already in use.");
      if (!v("cashier_name")) return formError("Cashier name is required.");
      var erec = { cashier_id: eid, cashier_name: v("cashier_name") };
      if (editing) state.cashiers[state.cashiers.findIndex(function (x) { return x.cashier_id === eid; })] = erec;
      else state.cashiers.push(erec);
    } else if (t === "transaction") {
      var rows = document.querySelectorAll("#line-rows .line-row");
      if (!rows.length) { updateOrderSaveState(); return; }
      var tid = parseInt(v("transaction_id"), 10);
      if (!(tid > 0)) return formError("Order number must be a positive whole number.");
      if (!editing && tx(tid)) return formError("Order #" + tid + " already exists.");
      var dt = v("date_time");
      if (!dt) return formError("Date & time is required.");
      var merged = {}, order = [];
      for (var i = 0; i < rows.length; i++) {
        var iid2 = rows[i].querySelector("[data-line=item]").value;
        var q = Number(rows[i].querySelector("[data-line=qty]").value);
        if (!(q >= 1) || q !== Math.floor(q)) return formError("Quantity must be at least 1.");
        if (!(iid2 in merged)) { merged[iid2] = 0; order.push(iid2); }
        merged[iid2] += q;
      }
      var trec = {
        transaction_id: tid,
        date_time: dt.replace("T", " ").slice(0, 16),
        customer_id: v("customer_id"),
        cashier_id: v("cashier_id"),
        payment_method: v("payment_method")
      };
      if (editing) {
        state.transactions[state.transactions.findIndex(function (x) { return x.transaction_id === tid; })] = trec;
        state.transaction_details = state.transaction_details.filter(function (d) { return d.transaction_id !== tid; });
      } else {
        state.transactions.push(trec);
      }
      order.forEach(function (k) {
        state.transaction_details.push({ transaction_id: tid, item_id: k, quantity: merged[k] });
      });
    }

    save();
    $("modal").close();
    var names = { item: "Menu item", customer: "Customer", cashier: "Cashier", transaction: "Order" };
    showNotice(names[t] + (editing ? " updated." : " saved."), "success");
    formCtx = null;
    rerender();
  }

  // ---------- Delete ----------
  function plural(n, w) { return n + " " + w + (n === 1 ? "" : "s"); }
  function doDelete(type, id) {
    if (type === "item") {
      var n = state.transaction_details.filter(function (d) { return d.item_id === id; }).length;
      if (n) return showNotice("Can't delete " + id + ": it appears in " + plural(n, "order") + ".", "error");
      if (!confirm("Delete menu item " + id + "?")) return;
      state.items = state.items.filter(function (x) { return x.item_id !== id; });
    } else if (type === "customer") {
      var nc = state.transactions.filter(function (t) { return t.customer_id === id; }).length;
      if (nc) return showNotice("Can't delete " + id + ": this customer has " + plural(nc, "order") + ".", "error");
      if (!confirm("Delete customer " + id + "?")) return;
      state.customers = state.customers.filter(function (x) { return x.customer_id !== id; });
    } else if (type === "cashier") {
      var ne = state.transactions.filter(function (t) { return t.cashier_id === id; }).length;
      if (ne) return showNotice("Can't delete " + id + ": this cashier handled " + plural(ne, "order") + ".", "error");
      if (!confirm("Delete cashier " + id + "?")) return;
      state.cashiers = state.cashiers.filter(function (x) { return x.cashier_id !== id; });
    } else if (type === "transaction") {
      var tid = Number(id);
      if (!confirm("Delete order #" + tid + " and its items?")) return;
      state.transactions = state.transactions.filter(function (x) { return x.transaction_id !== tid; });
      state.transaction_details = state.transaction_details.filter(function (d) { return d.transaction_id !== tid; });
    }
    save();
    showNotice("Deleted " + (type === "transaction" ? "order #" + id : id) + ".", "success");
    rerender();
  }

  function resetDemo() {
    if (!confirm("Restore the sample data? Your changes in this browser will be cleared.")) return;
    try { localStorage.removeItem(STORAGE_KEY); } catch (e) { /* ignore */ }
    state = clone(window.SEED_DATA);
    rerender();
    showNotice("Sample data restored.", "success");
  }

  // ---------- Events ----------
  function bind() {
    document.addEventListener("click", function (ev) {
      var el = ev.target.closest("button");
      if (!el) return;
      if (el.dataset.new) return openForm(el.dataset.new);
      if (el.dataset.measure) {
        shiftMeasure = el.dataset.measure;
        document.querySelectorAll("[data-measure]").forEach(function (b) {
          var on = b.dataset.measure === shiftMeasure;
          b.classList.toggle("active", on);
          b.setAttribute("aria-selected", on);
        });
        return renderShiftChart();
      }
      if (el.hasAttribute("data-reset")) return resetDemo();
      if (el.dataset.act) {
        var type = el.dataset.type, id = type === "transaction" ? Number(el.dataset.id) : el.dataset.id;
        if (el.dataset.act === "receipt") return openReceipt(id);
        if (el.dataset.act === "edit") return openForm(type, id);
        if (el.dataset.act === "delete") return doDelete(type, id);
      }
      if (el.dataset.r === "close") return $("receipt-modal").close();
      if (el.dataset.r === "edit") {
        var rid = Number(el.dataset.id);
        $("receipt-modal").close();
        return openForm("transaction", rid);
      }
      if (el.id === "modal-close" || el.id === "modal-cancel") return $("modal").close();
      if (el.id === "add-line") {
        $("modal-error").classList.add("hidden");
        $("line-rows").insertAdjacentHTML("beforeend", lineRowHtml(state.items[0].item_id, 1));
        recalcLines();
        var mb = $("modal-body");
        mb.scrollTop = mb.scrollHeight;
        return;
      }
      if (el.dataset.line === "remove") {
        el.closest(".line-row").remove();
        $("modal-error").classList.add("hidden");
        recalcLines();
      }
    });

    $("modal-body").addEventListener("input", function (ev) { if (ev.target.dataset.line) recalcLines(); });
    $("modal-body").addEventListener("change", function (ev) { if (ev.target.dataset.line) recalcLines(); });
    $("modal-form").addEventListener("submit", submitForm);

    ["tx-search", "tx-payment-filter", "tx-cashier-filter", "tx-shift-filter"].forEach(function (id) { $(id).addEventListener("input", renderTransactions); });
    ["item-search", "item-category-filter"].forEach(function (id) { $(id).addEventListener("input", renderItems); });
    ["customer-search", "customer-tier-filter"].forEach(function (id) { $(id).addEventListener("input", renderCustomers); });
    $("cashier-search").addEventListener("input", renderCashiers);
    $("receipt-modal").addEventListener("click", function (ev) { if (ev.target === $("receipt-modal")) $("receipt-modal").close(); });
    window.addEventListener("hashchange", route);
    bindTooltip();
  }

  bind();
  route();
})();
