// ДЭ-2027 09.02.06 — интерактивная консоль модулей 2–3 (Enhanced Pro Edition)
(function () {
  "use strict";

  var VAR_DEFS = [
    ["DOMAIN", "Домен и DNS-суффикс", "au-team.irpo"], ["REALM", "Kerberos REALM", "AU-TEAM.IRPO"],
    ["NETBIOS", "NetBIOS-имя домена", "AU-TEAM"], ["PASS", "Пароль из условия", "P@ssw0rd"],
    ["TZ", "Часовой пояс", "Europe/Moscow"], ["SSH_PORT", "SSH на серверах", "2027"],
    ["SSH_UID", "UID sshuser", "2027"], ["EXT_DNS", "DNS forwarder", "77.88.8.7"],
    ["NTP_POOL", "Вышестоящий NTP", "ntp.ru"], ["OSPF_AREA", "Зона OSPF", "0"],
    ["VLAN_SRV", "VLAN HQ-SRV", "100"], ["VLAN_CLI", "VLAN HQ-CLI", "200"], ["VLAN_MGT", "VLAN управления", "999"],
    ["ISP_HQ", "ISP → HQ-RTR", "172.16.1.1/28"], ["ISP_BR", "ISP → BR-RTR", "172.16.2.1/28"],
    ["HQ_RTR_WAN", "HQ-RTR → ISP", "172.16.1.2/28"], ["BR_RTR_WAN", "BR-RTR → ISP", "172.16.2.2/28"],
    ["HQ_RTR_V100", "HQ-RTR · VLAN 100", "192.168.100.1/27"], ["HQ_RTR_V200", "HQ-RTR · VLAN 200", "192.168.200.1/28"],
    ["HQ_RTR_V999", "HQ-RTR · VLAN 999", "192.168.99.1/29"], ["HQ_SRV", "HQ-SRV", "192.168.100.2/27"],
    ["HQ_CLI", "HQ-CLI · DHCP", "192.168.200.2/28"], ["DHCP_FROM", "DHCP · начало пула", "192.168.200.3"],
    ["DHCP_TO", "DHCP · конец пула", "192.168.200.14"], ["BR_RTR_FW", "BR-RTR → BR-FW", "172.16.3.1/30"],
    ["BR_FW_UP", "BR-FW → BR-RTR", "172.16.3.2/30"], ["BR_FW_LAN", "BR-FW → BR-SRV", "172.16.3.5/30"],
    ["BR_SRV", "BR-SRV", "172.16.3.6/30"], ["GRE_HQ", "GRE · HQ-RTR", "10.10.10.1/30"],
    ["GRE_BR", "GRE · BR-RTR", "10.10.10.2/30"], ["RID_HQ", "OSPF ID · HQ-RTR", "1.1.1.1"],
    ["RID_BR", "OSPF ID · BR-RTR", "2.2.2.2"], ["RID_FW", "OSPF ID · BR-FW", "3.3.3.3"],
    ["IF_ISP_WAN", "ISP · внешний DHCP", "ens19"], ["IF_ISP_HQ", "ISP · к HQ-RTR", "ens20"],
    ["IF_ISP_BR", "ISP · к BR-RTR", "ens21"], ["IF_HQRTR_WAN", "HQ-RTR · к ISP", "ens20"],
    ["IF_HQRTR_LAN", "HQ-RTR · транк HQ-NET", "ens21"], ["IF_BRRTR_WAN", "BR-RTR · к ISP", "ens20"],
    ["IF_BRRTR_FW", "BR-RTR · к BR-FW", "ens21"], ["IF_BRFW_UP", "BR-FW · uplink", "ens20"],
    ["IF_BRFW_LAN", "BR-FW · к BR-SRV", "ens21"], ["IF_HQSRV", "HQ-SRV · интерфейс", "ens19"],
    ["IF_HQCLI", "HQ-CLI · интерфейс", "ens19"], ["IF_BRSRV", "BR-SRV · интерфейс", "ens19"]
  ];

  var SNAPSHOT = [
    { vm:"20001", name:"isp", addresses:["ens19 · 10.207.205.109/20 (DHCP)","ens20 · 172.16.1.1/28","ens21 · 172.16.2.1/28"], routes:["default via 10.207.192.1 dev ens19 proto dhcp","10.207.192.0/20 dev ens19 proto dhcp","172.16.1.0/28 dev ens20 connected","172.16.2.0/28 dev ens21 connected"] },
    { vm:"20002", name:"hq-rtr.au-team.irpo", addresses:["ens20 · 172.16.1.2/28","ens21.100 · 192.168.100.1/27","ens21.200 · 192.168.200.1/28","ens21.999 · 192.168.99.1/29","tunnel1@ens20 · 10.10.10.1/30"], routes:["default via 172.16.1.1 dev ens20","10.10.10.0/30 dev tunnel1 connected","172.16.1.0/28 dev ens20 connected","192.168.99.0/29 dev ens21.999 connected"] },
    { vm:"20003", name:"br-rtr.au-team.irpo", addresses:["ens20 · 172.16.2.2/28","ens21 · 172.16.3.1/30","tunnel1@ens20 · 10.10.10.2/30"], routes:["default via 172.16.2.1 dev ens20","10.10.10.0/30 dev tunnel1 connected","172.16.2.0/28 dev ens20 connected","172.16.3.0/30 dev ens21 connected"] },
    { vm:"20004", name:"br-fw.au-team.irpo", addresses:["ens20 · 172.16.3.2/30","ens21 · 172.16.3.5/30"], routes:["default via 172.16.3.1 dev ens20","10.10.10.0/30 via 172.16.3.1 dev ens20 proto ospf metric 20","172.16.3.0/30 dev ens20 connected","172.16.3.4/30 dev ens21 connected"] },
    { vm:"20005", name:"hq-srv.au-team.irpo", addresses:["ens19 · 192.168.100.2/27"], routes:["default via 192.168.100.1 dev ens19","192.168.100.0/27 dev ens19 connected"] },
    { vm:"20006", name:"hq-cli.au-team.irpo", addresses:["ens19 · 192.168.200.2/28 (DHCP)"], routes:["default via 192.168.200.1 dev ens19 proto dhcp","192.168.200.0/28 dev ens19 proto dhcp"] },
    { vm:"20007", name:"br-srv.au-team.irpo", addresses:["ens19 · 172.16.3.6/30"], routes:["default via 172.16.3.5 dev ens19","172.16.3.4/30 dev ens19 connected"] }
  ];

  var FINDINGS = [
    { type:"issue", label:"Критично", title:"HQ-RTR: нет connected-маршрутов VLAN 100 и 200", text:"Адреса 192.168.100.1/27 и 192.168.200.1/28 назначены, но сетей 192.168.100.0/27 и 192.168.200.0/28 в таблице нет. Это надо проверить первым: клиент и сервер указывают шлюзом именно HQ-RTR." },
    { type:"issue", label:"Требует проверки", title:"OSPF не показывает маршруты пользовательских сетей", text:"На BR-FW есть только OSPF-маршрут 10.10.10.0/30; на HQ-RTR и BR-RTR OSPF-маршрутов в выводе нет. Сам по себе default не доказывает наличие обратной связности между HQ и BR." },
    { type:"pass", label:"Совпадает", title:"Базовые адреса и шлюзы согласованы", text:"Транзитные /28 и /30, адреса серверов и default gateways соответствуют схеме. У ISP есть внешний DHCP-маршрут и оба транзита к филиалам." },
    { type:"pass", label:"Совпадает", title:"GRE-адресация и DHCP на HQ-CLI", text:"Туннель имеет адреса 10.10.10.1/30 и 10.10.10.2/30 на противоположных концах. HQ-CLI получил 192.168.200.2/28 и шлюз 192.168.200.1 по DHCP. Ping туннеля этим выводом не проверен." },
    { type:"pending", label:"Нет данных", title:"NAT, DNS и состояние служб не проверялись", text:"Вывод ip addr и ip route не подтверждает NAT, правила firewall, DNS, доступность GRE, HTTP или Samba. Их нельзя отмечать как рабочие без отдельных проверок." }
  ];

  var MODULES = { m2:window.TASKS_M2 || [], m3:window.TASKS_M3 || [] };
  var ALL_TASKS = MODULES.m2.concat(MODULES.m3);
  var NODES = ["ISP", "HQ-RTR", "BR-RTR", "BR-FW", "HQ-SRV", "BR-SRV", "HQ-CLI"];
  var STORE = { vars:"de2027-vars", progress:"de2027-progress-v2", opened:"de2027-open-v2", view:"de2027-view-v2", notes:"de2027-notes-v1" };
  var vars = {}, toastTimer = null, renderTimer = null;
  VAR_DEFS.forEach(function (d) { vars[d[0]] = d[2]; });

  function readStore(key) {
    try { var value = JSON.parse(localStorage.getItem(key) || "{}"); return value && typeof value === "object" && !Array.isArray(value) ? value : {}; }
    catch (e) { return {}; }
  }
  function writeStore(key, value) { try { localStorage.setItem(key, JSON.stringify(value)); } catch (e) {} }
  function esc(value) { return String(value == null ? "" : value).replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;").replace(/"/g,"&quot;"); }
  function norm(value) { return String(value || "").toLowerCase().replace(/ё/g,"е"); }

  var savedVars = readStore(STORE.vars);
  Object.keys(savedVars).forEach(function (key) { if (key in vars && typeof savedVars[key] === "string") vars[key] = savedVars[key]; });
  var state = {
    view:"dashboard", returnView:"dashboard", query:"", progress:readStore(STORE.progress), opened:readStore(STORE.opened), notes:readStore(STORE.notes),
    filters:{m2:"all",m3:"all"}, nodes:{m2:"all",m3:"all"}
  };
  var savedView = readStore(STORE.view).view;
  if (["dashboard","m2","m3","topology","audit","info"].indexOf(savedView) !== -1) state.view = savedView;
  if (!Object.keys(state.opened).length) state.opened.m2t0 = true;

  function derived() { vars.REALM = vars.DOMAIN.toUpperCase(); vars.NETBIOS = vars.DOMAIN.split(".")[0].toUpperCase(); }
  function cidr(value) {
    var match = /^(\d+\.\d+\.\d+\.\d+)\/(\d+)$/.exec(value || "");
    if (!match) return null;
    var ip = match[1].split(".").map(Number), prefix = Number(match[2]);
    if (prefix < 0 || prefix > 32 || ip.some(function (octet) { return octet < 0 || octet > 255; })) return null;
    var mask = [0,1,2,3].map(function (i) { var bits = Math.max(0,Math.min(8,prefix-i*8)); return bits === 0 ? 0 : 256-Math.pow(2,8-bits); });
    var network = ip.map(function (octet,i) { return octet & mask[i]; });
    return { ip:match[1], pfx:String(prefix), mask:mask.join("."), net:network.join("."), rev:network.slice().reverse().join(".")+".in-addr.arpa" };
  }
  function subst(text) {
    derived();
    return String(text || "").replace(/\{\{\s*([A-Z_0-9]+)(?:\.(ip|net|mask|pfx|rev))?\s*\}\}/g,function (match,key,modifier) {
      if (!(key in vars)) return match;
      if (!modifier) return vars[key];
      var parsed = cidr(vars[key]); return parsed ? parsed[modifier] : match;
    });
  }

  function taskById(id) { return ALL_TASKS.find(function (task) { return task.id === id; }); }
  function moduleOf(task) { return MODULES.m2.indexOf(task) !== -1 ? "m2" : "m3"; }
  function doneCount(tasks) { return tasks.filter(function (task) { return !!state.progress[task.id]; }).length; }
  function percent(tasks) { return tasks.length ? Math.round(doneCount(tasks)/tasks.length*100) : 0; }
  function saveProgress() { writeStore(STORE.progress,state.progress); }
  function saveOpened() { writeStore(STORE.opened,state.opened); }
  function saveNotes() { writeStore(STORE.notes,state.notes); }
  function toast(message) {
    var el = document.getElementById("toast"); el.textContent = message; el.classList.remove("hidden");
    clearTimeout(toastTimer); toastTimer = setTimeout(function () { el.classList.add("hidden"); },1800);
  }

  function copyText(text,button) {
    function ok() {
      toast("Скопировано в буфер обмена");
      if (button) { var old = button.textContent; button.classList.add("done"); button.textContent = "Скопировано"; setTimeout(function () { button.classList.remove("done"); button.textContent = old; },1400); }
    }
    function fallback() {
      var area = document.createElement("textarea"); area.value = text; area.style.position = "fixed"; area.style.opacity = "0";
      document.body.appendChild(area); area.select();
      try { if (document.execCommand("copy")) ok(); else toast("Не удалось скопировать"); } catch (e) { toast("Не удалось скопировать"); }
      document.body.removeChild(area);
    }
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(text).then(ok,fallback); else fallback();
  }

  function blockHtml(block) {
    var cls = "block"+(block.danger?" danger":"")+(block.manual?" manual":"");
    var noteCls = "block-note"+(block.danger?" danger":(block.manual?" warn":""));
    var flag = block.danger?'<span class="block-flag danger">осторожно</span>':(block.manual?'<span class="block-flag">вручную</span>':"");
    var where = block.node?' <span class="where" data-jump-node="'+esc(block.node)+'" title="Фильтровать по узлу '+esc(block.node)+'">'+esc(block.node)+"</span>":"";
    return '<div class="'+cls+'"><div class="block-head"><span class="block-title">'+esc(subst(block.title||"Команды"))+where+flag+'</span><button class="copy" type="button" data-action="copy">Копировать</button></div><pre class="code">'+esc(subst(block.code))+"</pre>"+(block.note?'<div class="'+noteCls+'">'+esc(subst(block.note))+"</div>":"")+"</div>";
  }

  function taskHtml(task) {
    var isOpen = !!state.opened[task.id], isDone = !!state.progress[task.id];
    var userNote = state.notes[task.id] || "";
    var nodes = task.nodes.map(function (node) { return '<span class="badge" data-jump-node="'+esc(node)+'">'+esc(node)+"</span>"; }).join("");
    var html = '<article class="task'+(isDone?" completed":"")+'" id="'+task.id+'" data-module="'+moduleOf(task)+'">';
    html += '<div class="task-head"><button class="task-toggle" type="button" data-action="toggle" data-id="'+task.id+'" aria-expanded="'+isOpen+'" aria-controls="body-'+task.id+'"><span class="task-num">'+esc(task.num)+'</span><span class="task-heading"><span class="task-title">'+esc(subst(task.title))+'</span><span class="badges">'+nodes+'</span></span><span class="chevron" aria-hidden="true"></span></button>';
    html += '<button class="task-complete" type="button" data-action="complete" data-id="'+task.id+'" aria-pressed="'+isDone+'">'+(isDone?"Выполнено":"Отметить")+'</button></div>';
    html += '<div class="task-body'+(isOpen?"":" hidden")+'" id="body-'+task.id+'">';
    if (task.desc) html += '<p class="task-desc">'+esc(subst(task.desc))+"</p>";
    task.blocks.forEach(function (block) { html += blockHtml(block); });
    if (task.checks && task.checks.length) {
      html += '<div class="checks"><div class="checks-title">Как проверить (для отчёта и самоконтроля)</div>';
      task.checks.forEach(function (check) { html += blockHtml({title:"Проверка",node:check.node,code:check.code,note:check.note}); });
      html += "</div>";
    }
    html += '<div class="user-note-box"><label for="note-'+task.id+'">Заметка для отчёта / скриншота ('+esc(task.num)+'):</label><input id="note-'+task.id+'" class="user-note-input" data-note-id="'+task.id+'" value="'+esc(userNote)+'" placeholder="Например: скриншот сделал, порт 8080 отвечает..."></div>';
    return html+"</div></article>";
  }

  function taskText(task) {
    var parts = [task.num,task.title,task.desc,task.nodes.join(" "),state.notes[task.id]||""];
    task.blocks.forEach(function (block) { parts.push(block.title,block.node,block.code,block.note); });
    (task.checks || []).forEach(function (check) { parts.push(check.node,check.code,check.note); });
    return norm(subst(parts.join(" ")));
  }
  function matchesQuery(task,query) { var text = taskText(task); return norm(query).trim().split(/\s+/).filter(Boolean).every(function (word) { return text.indexOf(word) !== -1; }); }
  function visibleTasks(module) {
    return MODULES[module].filter(function (task) {
      var filter = state.filters[module], node = state.nodes[module];
      return (filter === "all" || (filter === "done") === !!state.progress[task.id]) && (node === "all" || task.nodes.indexOf(node) !== -1);
    });
  }

  function renderModule(module) {
    var tasks = visibleTasks(module);
    document.getElementById("tasks-"+module).innerHTML = tasks.map(taskHtml).join("");
    document.getElementById("empty-"+module).classList.toggle("hidden",tasks.length > 0);
    document.getElementById("task-index-"+module).innerHTML = tasks.map(function (task) {
      return '<button class="task-link'+(state.progress[task.id]?" done":"")+'" type="button" data-task-link="'+task.id+'" title="'+esc(subst(task.title))+'"><span class="task-link-num">'+esc(task.num)+'</span><span class="task-link-title">'+esc(subst(task.title))+'</span><span class="task-link-state"></span></button>';
    }).join("");
    document.getElementById("node-filter-"+module).value = state.nodes[module];
    document.querySelectorAll("#view-"+module+" [data-filter]").forEach(function (button) { button.classList.toggle("active",button.dataset.filter === state.filters[module]); });
  }

  function updateProgressUI() {
    var value = percent(ALL_TASKS);
    document.getElementById("progress-percent").textContent = value+"%";
    document.getElementById("progress-count").textContent = doneCount(ALL_TASKS)+" из "+ALL_TASKS.length+" заданий";
    document.getElementById("progress-bar").style.width = value+"%";
    document.getElementById("progress-track").setAttribute("aria-valuenow",String(value));
    document.getElementById("nav-m2-count").textContent = doneCount(MODULES.m2)+"/"+MODULES.m2.length;
    document.getElementById("nav-m3-count").textContent = doneCount(MODULES.m3)+"/"+MODULES.m3.length;
  }

  function nextTask() { return ALL_TASKS.find(function (task) { return !state.progress[task.id]; }) || null; }
  function renderDashboard() {
    var next = nextTask(), done = doneCount(ALL_TASKS), issues = FINDINGS.filter(function (f) { return f.type === "issue"; }).length;
    var nextHtml = next ? '<span class="eyebrow">Следующий шаг</span><span class="task-ref">'+esc(next.num)+' · '+esc(next.nodes.join(" / "))+'</span><h2>'+esc(subst(next.title))+'</h2><p>Открой задание, выполни команды по блокам и заверши проверкой результата.</p><button class="btn" type="button" data-go-task="'+next.id+'">Продолжить</button>' : '<span class="eyebrow">Все задания отмечены</span><h2>Финальный контроль</h2><p>Прогресс заполнен. Сверь стенд с аудитом и выполни сквозные проверки ещё раз.</p><button class="btn" type="button" data-view="audit">Открыть аудит</button>';
    function route(module,num,title,text) {
      var count = doneCount(MODULES[module]);
      return '<div class="route-row'+(count === MODULES[module].length?" done":"")+'"><span class="route-num">'+num+'</span><div><h3>'+title+'</h3><p>'+text+'</p></div><button class="text-btn" type="button" data-view="'+module+'">'+count+'/'+MODULES[module].length+' · открыть</button></div>';
    }
    document.getElementById("dashboard-content").innerHTML = '<div class="hero"><div class="hero-copy"><span class="eyebrow">ДЭ-2027 · интерактивный полевой справочник</span><h1 id="dashboard-title">От стенда —<br><em>к результату.</em></h1><p>Команды ALT Linux под твой вариант (BR-SRV: '+esc(vars.BR_SRV)+'), последовательность работы и проверки каждого критерия. Без лишних переходов — всё необходимое в одной консоли.</p><div class="hero-actions"><button class="btn btn-primary" type="button" data-continue>Открыть рабочий план</button><button class="btn btn-ghost" type="button" data-action="vars">Настроить адреса</button></div></div><div class="hero-side"><span class="eyebrow">Новый снимок · 15.12.2026</span><h2>'+issues+' сетевых замечания</h2><p>Адреса назначены, но маршруты VLAN 100/200 и OSPF требуют проверки. Это разбор вывода, а не live-тест.</p><button type="button" data-view="audit">Разобрать снимок →</button></div></div>'+
      '<div class="metrics-grid"><div class="metric"><span class="metric-label">Всего заданий</span><strong class="metric-value">'+ALL_TASKS.length+'</strong><span class="metric-note">Модули 2 и 3</span></div><div class="metric"><span class="metric-label">Выполнено</span><strong class="metric-value accent">'+done+'</strong><span class="metric-note">Сохранено в браузере</span></div><div class="metric"><span class="metric-label">Осталось</span><strong class="metric-value">'+(ALL_TASKS.length-done)+'</strong><span class="metric-note">До полного прогресса</span></div><div class="metric"><span class="metric-label">Замечания стенда</span><strong class="metric-value orange">'+issues+'</strong><span class="metric-note">По последнему снимку</span></div></div>'+
      '<div class="dashboard-grid"><section class="section-card"><div class="section-card-head"><h2>Маршрут подготовки</h2><span>LOCAL / AUTOSAVE</span></div>'+route("m2","02","Администрирование","Сначала базовые службы и сетевая связность")+route("m3","03","Эксплуатация","После стабильного результата модуля 2")+'<div class="route-row"><span class="route-num">05</span><div><h3>Аудит и финальные проверки</h3><p>Не отмечай связность по одному наличию адресов</p></div><button class="text-btn" type="button" data-view="audit">открыть</button></div></section><section class="section-card next-task">'+nextHtml+'</section></div>';
  }

  function renderSearch() {
    var results = ALL_TASKS.filter(function (task) { return matchesQuery(task,state.query); });
    document.getElementById("search-results").innerHTML = results.map(taskHtml).join("");
    document.getElementById("search-summary").textContent = "Запрос: «"+state.query.trim()+"» · найдено: "+results.length;
    document.getElementById("no-results").classList.toggle("hidden",results.length > 0);
  }

  function topoNode(name,address,primary) { return '<div class="topo-node'+(primary?" primary":"")+'" data-topo-filter="'+name+'" title="Нажми, чтобы открыть задания узла '+name+'"><strong>'+name+'</strong><span>'+esc(address)+'</span></div>'; }
  function renderTopology() {
    var addressKeys = ["ISP_HQ","ISP_BR","HQ_RTR_WAN","BR_RTR_WAN","HQ_RTR_V100","HQ_RTR_V200","HQ_RTR_V999","HQ_SRV","HQ_CLI","BR_RTR_FW","BR_FW_UP","BR_FW_LAN","BR_SRV","GRE_HQ","GRE_BR"];
    var rows = addressKeys.map(function (key) {
      var def = VAR_DEFS.find(function (d) { return d[0] === key; }), parsed = cidr(vars[key]);
      return "<tr><td>"+esc(def[1])+"</td><td>"+esc(vars[key])+"</td><td>"+(parsed?esc(parsed.net+"/"+parsed.pfx):"—")+"</td></tr>";
    }).join("");
    document.getElementById("topology-content").innerHTML = '<div class="page-heading"><div><span class="eyebrow">Схема · клик по узлу фильтрует задания</span><h1 id="topology-title">Топология и адреса</h1><p>Семь узлов, два транзита от ISP, GRE/IPsec между маршрутизаторами и BR-FW перед BR-SRV.</p></div><span class="module-stamp">NET</span></div>'+
      '<div class="topology-map"><div class="topo-zone"><div class="topo-zone-title">Главная площадка</div>'+topoNode("HQ-SRV",vars.HQ_SRV)+topoNode("HQ-CLI",vars.HQ_CLI)+topoNode("HQ-RTR",vars.HQ_RTR_WAN,true)+'</div><div class="topo-link"><span>172.16.1.0/28</span></div><div class="topo-zone"><div class="topo-zone-title">Внешняя сеть</div>'+topoNode("ISP",vars.IF_ISP_WAN+" · DHCP",true)+topoNode("WEB / NTP / DNS","nginx · chrony")+'</div><div class="topo-link"><span>172.16.2.0/28</span></div><div class="topo-zone"><div class="topo-zone-title">Филиал</div>'+topoNode("BR-RTR",vars.BR_RTR_WAN,true)+topoNode("BR-FW",vars.BR_FW_UP+" ↔ "+vars.BR_FW_LAN)+topoNode("BR-SRV",vars.BR_SRV)+'</div></div>'+
      '<div class="tunnel-banner">GRE / OSPF / IPsec · '+esc(vars.GRE_HQ)+' ↔ '+esc(vars.GRE_BR)+' · tunnel1</div>'+
      '<section class="content-section"><h2>План адресации</h2><div class="table-wrap"><table><thead><tr><th>Интерфейс / узел</th><th>Адрес</th><th>Сеть</th></tr></thead><tbody>'+rows+'</tbody></table></div></section>';
  }

  function renderAudit() {
    var issueCount = FINDINGS.filter(function (f) { return f.type === "issue"; }).length;
    var passCount = FINDINGS.filter(function (f) { return f.type === "pass"; }).length;
    var findings = FINDINGS.map(function (finding,index) { return '<article class="finding '+finding.type+'"><div class="finding-label"><span>'+esc(finding.label)+'</span><span>0'+(index+1)+'</span></div><h3>'+esc(finding.title)+'</h3><p>'+esc(finding.text)+'</p></article>'; }).join("");
    var nodes = SNAPSHOT.map(function (node,index) {
      return '<details class="audit-node"'+(index === 1?" open":"")+'><summary><strong>'+esc(node.name)+'</strong><span>'+node.addresses.length+' addr / '+node.routes.length+' routes</span><span class="vm">VM '+node.vm+'</span></summary><div class="audit-node-body"><div><h4>IPv4 / интерфейсы</h4><ul class="audit-list">'+node.addresses.map(function (item) { return "<li>"+esc(item)+"</li>"; }).join("")+'</ul></div><div><h4>Таблица маршрутизации</h4><ul class="audit-list">'+node.routes.map(function (item) { return "<li>"+esc(item)+"</li>"; }).join("")+'</ul></div></div></details>';
    }).join("");
    var diagnostics = blockHtml({title:"Сначала: VLAN и connected routes",node:"HQ-RTR",code:"ip -br link\nip -br addr show dev ens21\nip addr show dev ens21.100\nip addr show dev ens21.200\nip route show table main\nping -c 3 192.168.100.2\nping -c 3 192.168.200.2",note:"UP в кратком выводе не заменяет проверку carrier, VLAN и ping. Сверь /etc/net/ifaces/ens21*."})+
      blockHtml({title:"Затем: соседство и маршруты OSPF",node:"HQ-RTR / BR-RTR / BR-FW",code:"vtysh -c \"show ip ospf neighbor\"\nvtysh -c \"show ip ospf route\"\nvtysh -c \"show ip route ospf\"\nvtysh -c \"show running-config\"",note:"Выполняй на каждом из трёх узлов и сравнивай router-id, сети в network и соседство на tunnel1."})+
      blockHtml({title:"Сквозная связность после исправлений",node:"HQ-SRV / HQ-CLI",code:"ping -c 3 10.10.10.2\nping -c 3 172.16.3.6\ntraceroute 172.16.3.6\nip route get 172.16.3.6",note:"Ping и traceroute выполняй с обеих сторон. Один успешный запрос не заменяет обратный маршрут и firewall."});
    document.getElementById("audit-content").innerHTML = '<div class="page-heading"><div><span class="eyebrow">Статический разбор · VM 20001–20007</span><h1 id="audit-title">Аудит снимка стенда</h1><p>Зафиксировано по присланным ip addr и ip route. Это не мониторинг в реальном времени и не результат ping.</p></div><span class="module-stamp">CHK</span></div>'+
      '<div class="snapshot-note"><span>●</span><div><strong>Дата снимка: 15.12.2026.</strong> Сохранены IPv4-адреса и маршруты из вывода; link-local IPv6 и служебные неактивные gre0/gretap0/erspan0 сокращены.</div></div>'+
      '<div class="audit-summary"><div class="audit-stat issue"><strong>'+issueCount+'</strong><span>сетевых замечания</span></div><div class="audit-stat pass"><strong>'+passCount+'</strong><span>подтверждённые группы</span></div><div class="audit-stat"><strong>7</strong><span>узлов в снимке</span></div></div>'+
      '<div class="findings-grid">'+findings+'</div><section class="content-section"><h2>Порядок диагностики</h2>'+diagnostics+'</section><section class="content-section"><h2>Исходные данные по узлам</h2>'+nodes+'</section>';
  }

  function renderInfo() {
    var aptFix = blockHtml({title:"Wrong method (without TLS): официальный mirror",node:"BR-SRV / любой узел ALT",code:"backup=\"/root/apt-sources-backup-$(date +%Y%m%d-%H%M%S)\"\nmkdir -p \"$backup\"\ncp -a /etc/apt/sources.list /etc/apt/sources.list.d \"$backup\"/\ngrep -rlE 'https?://mirror\\.yandex\\.ru/altlinux' /etc/apt/sources.list /etc/apt/sources.list.d 2>/dev/null |\n  xargs -r sed -i -E 's#https?://mirror\\.yandex\\.ru/altlinux#http://ftp.altlinux.org/pub/distributions/ALTLinux#g'\napt-get clean\napt-get update",note:"Для ошибки при скачивании RPM с mirror.yandex.ru. Создаётся резервная копия конфигов, меняется только адрес Yandex mirror; ветка p11 и проверки подписей сохраняются."})+
      blockHtml({title:"Повторить установку после исправления",node:"BR-SRV",code:"apt-get install -y task-samba-dc",note:"Если ошибка была на другом узле или пакете, подставь вместо task-samba-dc исходный пакет. Для обычных сбоев кеша без Wrong method достаточно apt-get clean && apt-get update."});
    document.getElementById("info-content").innerHTML = '<div class="page-heading"><div><span class="eyebrow">Порядок действий и типовые риски</span><h1 id="info-title">Памятка на экзамен</h1><p>Коротко о последовательности, преднастроенных службах и шагах, после которых нужен контроль.</p></div><span class="module-stamp">?</span></div><div class="info-grid">'+
      '<section class="info-card"><h2>Порядок работы</h2><ul><li>Заполни «Мой вариант» и сделай снапшоты ВМ.</li><li>Порядок: ISP → HQ-RTR / BR-RTR → BR-FW → HQ-SRV / BR-SRV → HQ-CLI.</li><li>После каждого блока выполняй «Как проверить» — не копи ошибки до конца.</li><li>Держи открытой консоль ВМ: SSH может отвалиться после ошибки в firewall.</li><li>Отчёты: ФамилияУчастникаМодуль2 и ФамилияУчастникаМодуль3.</li></ul></section>'+
      '<section class="info-card"><h2>Что преднастроено по КИМ</h2><ul><li>Адресация, NAT, IP-туннель и динамическая маршрутизация — но фактически проверь их по аудиту.</li><li>sshuser на серверах и net_admin на роутерах; SSH серверов: '+esc(vars.SSH_PORT)+'.</li><li>DHCP и DNS. На BR-SRV проверь уже развёрнутый Samba DC до любых действий с доменом.</li><li>На HQ-SRV два дополнительных диска по 1 ГБ.</li></ul></section>'+
      '<section class="info-card wide"><h2>Учётные записи из условия</h2><div class="table-wrap"><table><thead><tr><th>Где</th><th>Пользователь</th><th>Пароль / примечание</th></tr></thead><tbody><tr><td>Серверы</td><td>sshuser · UID '+esc(vars.SSH_UID)+'</td><td>'+esc(vars.PASS)+' · sudo NOPASSWD</td></tr><tr><td>Роутеры и BR-FW</td><td>net_admin</td><td>'+esc(vars.PASS)+' · sudo NOPASSWD</td></tr><tr><td>Домен</td><td>administrator / hquser1–5</td><td>'+esc(vars.PASS)+'</td></tr><tr><td>nginx auth</td><td>WEB</td><td>'+esc(vars.PASS)+'</td></tr><tr><td>Кибер Бэкап</td><td>irpoadmin · irpo</td><td>'+esc(vars.PASS)+'</td></tr><tr><td>testapp / webdb</td><td colspan="2">Сверь readme.txt и dump.sql на Additional.iso — параметры редакций отличаются.</td></tr></tbody></table></div></section>'+
      '<section class="info-card"><h2>Опасные шаги</h2><ul><li>Очистка /var/lib/samba уничтожает домен.</li><li>DROP и DNAT могут отрезать управление.</li><li>Не перезаписывай fstab, sshd_config и rsyslog.conf целиком.</li><li>Перед restart sshd выполни sshd -t.</li><li>update-kernel && reboot — только со снапшотом.</li><li>Команды с heredoc перезаписывают указанный конфиг.</li></ul></section>'+
      '<section class="info-card wide"><h2>Если apt-get зависает или не скачивает RPM</h2>'+aptFix+'<p>Имена интерфейсов: <code>ip -c -br a</code>. Сеть ALT: <code>/etc/net/ifaces/&lt;iface&gt;/</code>. Параметры контейнеров и БД сверяй с readme.txt на Additional.iso.</p></section>'+
      '<section class="info-card wide"><h2>Отличия КИМ 2027</h2><ul><li>Роутеры и BR-FW — ALT Linux: iptables, GRE (iptun), FRR (vtysh), не EcoRouter и не WireGuard.</li><li>BR-FW стоит между BR-RTR и BR-SRV: FW-NET 172.16.3.0/30 и BR-NET 172.16.3.4/30.</li><li>Контейнер приложения в материалах может называться tespapp — сохраняй имя из предоставленного readme.</li><li>Статический аудит не заменяет ping, traceroute, curl и проверки состояния служб.</li></ul></section></div>';
  }

  function render() {
    derived(); updateProgressUI();
    document.querySelectorAll(".view").forEach(function (view) { view.classList.toggle("hidden",view.id !== "view-"+state.view); });
    document.querySelectorAll(".nav-item[data-view]").forEach(function (button) { button.classList.toggle("active",button.dataset.view === state.view); });
    if (state.view === "dashboard") renderDashboard();
    else if (state.view === "m2" || state.view === "m3") renderModule(state.view);
    else if (state.view === "search") renderSearch();
    else if (state.view === "topology") renderTopology();
    else if (state.view === "audit") renderAudit();
    else if (state.view === "info") renderInfo();
  }

  function closeSidebar() { document.body.classList.remove("sidebar-open"); document.getElementById("menu-btn").setAttribute("aria-expanded","false"); }
  function setView(view,scroll) {
    if (["dashboard","m2","m3","topology","audit","info"].indexOf(view) === -1) return;
    state.view = view; state.query = ""; document.getElementById("search").value = "";
    writeStore(STORE.view,{view:view}); render(); closeSidebar();
    if (scroll !== false) window.scrollTo({top:0,behavior:"auto"});
  }
  function goToTask(id) {
    var task = taskById(id); if (!task) return;
    state.opened[id] = true; saveOpened(); setView(moduleOf(task),false);
    requestAnimationFrame(function () { var el = document.getElementById(id); if (el) { el.scrollIntoView({behavior:"smooth",block:"start"}); el.querySelector(".task-toggle").focus({preventScroll:true}); } });
  }

  function varGroup(key) {
    if (key.indexOf("IF_") === 0) return "Интерфейсы";
    if (["ISP_HQ","ISP_BR","HQ_RTR_WAN","BR_RTR_WAN","HQ_RTR_V100","HQ_RTR_V200","HQ_RTR_V999","HQ_SRV","HQ_CLI","DHCP_FROM","DHCP_TO","BR_RTR_FW","BR_FW_UP","BR_FW_LAN","BR_SRV","GRE_HQ","GRE_BR"].indexOf(key) !== -1) return "Адресация";
    if (["VLAN_SRV","VLAN_CLI","VLAN_MGT","RID_HQ","RID_BR","RID_FW","OSPF_AREA"].indexOf(key) !== -1) return "VLAN и маршрутизация";
    return "Основные параметры";
  }
  function renderVars() {
    var groups = {};
    VAR_DEFS.forEach(function (def) { var group = varGroup(def[0]); (groups[group] || (groups[group] = [])).push(def); });
    document.getElementById("vars-grid").innerHTML = Object.keys(groups).map(function (group) {
      return '<section class="var-group"><h3>'+group+'</h3><div class="vars-grid">'+groups[group].map(function (def) {
        return '<div class="var-item" data-search="'+esc(norm(def[0]+" "+def[1]))+'"><label for="v-'+def[0]+'">'+esc(def[1])+'</label><input id="v-'+def[0]+'" data-key="'+def[0]+'" value="'+esc(vars[def[0]])+'" spellcheck="false"><small>'+def[0]+'</small></div>';
      }).join("")+"</div></section>";
    }).join("");
  }
  function openDialog(id) {
    document.querySelectorAll("dialog[open]").forEach(function (dialog) { dialog.close(); });
    document.getElementById(id).showModal();
  }

  function needsManualReview(block,code) {
    if (block.danger || block.manual) return true;
    if (/<(?!\/dev\/null>)[A-Za-zА-Яа-я_][^>\n]*>/.test(code)) return true;
    if (/(^|\n)\s*(realm\s+join|ssh-copy-id|scp\s|kinit\s|openssl\s+req|visudo\b|vim\s|admc\s*$|bash\s+.*install_gui|bash\s+\/mnt\/CyberBackup)/i.test(code)) return true;
    return /(^|\n)\s*(https?:\/\/|создать\s|три раза\s|в веб-|cat\s+>\s+в\s)/i.test(code);
  }
  function buildScript() {
    var node = document.getElementById("script-node").value || "HQ-SRV", skipped = 0;
    var out = ["#!/bin/bash","# ДЭ-2027 09.02.06 · "+node+" · модули 2–3","# Запуск от root. Перед запуском: снапшот и ручная проверка.","# Блоки с риском, интерактивным вводом и placeholders закомментированы.",""];
    ALL_TASKS.forEach(function (task) {
      var blocks = task.blocks.filter(function (block) { return block.node === node; });
      if (!blocks.length) return;
      out.push("# ============================================================","# "+task.num+" "+subst(task.title),"# ============================================================");
      blocks.forEach(function (block) {
        var code = subst(block.code), manual = needsManualReview(block,code);
        out.push("","# --- "+subst(block.title||"Команды")+" ---");
        if (block.note) out.push("# ПРИМЕЧАНИЕ: "+subst(block.note).replace(/\n/g," "));
        if (manual) { skipped++; out.push("# !!! ТРЕБУЕТ РУЧНОГО ВЫПОЛНЕНИЯ / ПРОВЕРКИ:"); code.split("\n").forEach(function (line) { out.push("# "+line); }); }
        else out.push(code);
      });
      (task.checks || []).forEach(function (check) {
        if (check.node !== node) return;
        out.push("# --- ПРОВЕРКА: "+(check.note||"")+" ---");
        subst(check.code).split("\n").forEach(function (line) { out.push("# "+line); });
      });
      out.push("");
    });
    out.splice(4,0,"# Закомментировано блоков для ручной работы: "+skipped);
    document.getElementById("script-out").textContent = out.join("\n");
  }

  document.addEventListener("click",function (event) {
    var topoNodeEl = event.target.closest("[data-topo-filter]");
    if (topoNodeEl && NODES.indexOf(topoNodeEl.dataset.topoFilter) !== -1) {
      state.nodes.m2 = topoNodeEl.dataset.topoFilter;
      state.nodes.m3 = topoNodeEl.dataset.topoFilter;
      setView("m2");
      toast("Фильтр по узлу: " + topoNodeEl.dataset.topoFilter);
      return;
    }
    var button = event.target.closest("button"); if (!button) return;
    if (button.dataset.view) { setView(button.dataset.view); return; }
    if (button.dataset.taskLink) { goToTask(button.dataset.taskLink); return; }
    if (button.dataset.goTask) { goToTask(button.dataset.goTask); return; }
    if (button.hasAttribute("data-continue")) { var next = nextTask(); if (next) goToTask(next.id); else setView("audit"); return; }
    if (button.dataset.action === "vars") { openDialog("vars-dialog"); return; }
    if (button.dataset.action === "copy") { var block = button.closest(".block"), pre = block && block.querySelector("pre.code"); if (pre) copyText(pre.textContent+"\n",button); return; }
    if (button.dataset.action === "toggle") {
      var id = button.dataset.id, body = document.getElementById("body-"+id); state.opened[id] = !state.opened[id]; saveOpened();
      button.setAttribute("aria-expanded",String(state.opened[id])); body.classList.toggle("hidden",!state.opened[id]); return;
    }
    if (button.dataset.action === "complete") { var taskId = button.dataset.id; state.progress[taskId] = !state.progress[taskId]; if (!state.progress[taskId]) delete state.progress[taskId]; saveProgress(); render(); return; }
    if (button.dataset.filter && (state.view === "m2" || state.view === "m3")) { state.filters[state.view] = button.dataset.filter; render(); return; }
    if (button.dataset.expand && (state.view === "m2" || state.view === "m3")) { var open = button.dataset.expand === "all"; visibleTasks(state.view).forEach(function (task) { state.opened[task.id] = open; }); saveOpened(); render(); }
  });

  document.getElementById("tasks-m2").addEventListener("input", function(e) {
    if (e.target.classList.contains("user-note-input")) {
      state.notes[e.target.dataset.noteId] = e.target.value;
      saveNotes();
    }
  });
  document.getElementById("tasks-m3").addEventListener("input", function(e) {
    if (e.target.classList.contains("user-note-input")) {
      state.notes[e.target.dataset.noteId] = e.target.value;
      saveNotes();
    }
  });

  document.getElementById("menu-btn").onclick = function () { document.body.classList.add("sidebar-open"); this.setAttribute("aria-expanded","true"); };
  document.getElementById("sidebar-close").onclick = closeSidebar;
  document.getElementById("sidebar-backdrop").onclick = closeSidebar;
  document.getElementById("btn-vars").onclick = function () { openDialog("vars-dialog"); };
  document.getElementById("btn-script").onclick = function () { buildScript(); openDialog("script-dialog"); };
  document.getElementById("btn-print").onclick = function () { window.print(); };
  document.getElementById("btn-help-side").onclick = function () { closeSidebar(); openDialog("help-dialog"); };
  document.getElementById("progress-reset").onclick = function () { if (window.confirm("Сбросить отметки выполнения всех заданий? Значения варианта сохранятся.")) { state.progress = {}; saveProgress(); render(); toast("Прогресс сброшен"); } };

  var searchTimer = null;
  document.getElementById("search").addEventListener("input",function () {
    var input = this; clearTimeout(searchTimer);
    searchTimer = setTimeout(function () {
      state.query = input.value;
      if (state.query.trim()) { if (state.view !== "search") state.returnView = state.view; state.view = "search"; }
      else if (state.view === "search") state.view = state.returnView === "search" ? "dashboard" : state.returnView;
      render();
    },90);
  });
  ["m2","m3"].forEach(function (module) { document.getElementById("node-filter-"+module).onchange = function () { state.nodes[module] = this.value; render(); }; });

  document.getElementById("vars-grid").addEventListener("input",function (event) {
    var input = event.target.closest("input[data-key]"); if (!input) return;
    vars[input.dataset.key] = input.value; writeStore(STORE.vars,vars);
    var def = VAR_DEFS.find(function (d) { return d[0] === input.dataset.key; });
    if (def && def[2].indexOf("/") !== -1) input.setAttribute("aria-invalid",String(!cidr(input.value)));
    document.getElementById("vars-saved").textContent = "Сохранено в этом браузере";
    clearTimeout(renderTimer); renderTimer = setTimeout(render,100);
  });
  document.getElementById("vars-search").addEventListener("input",function () {
    var query = norm(this.value), visible = 0;
    document.querySelectorAll(".var-item").forEach(function (item) { var show = item.dataset.search.indexOf(query) !== -1; item.classList.toggle("hidden",!show); if (show) visible++; });
    document.querySelectorAll(".var-group").forEach(function (group) { group.classList.toggle("hidden",!group.querySelector(".var-item:not(.hidden)")); });
    document.getElementById("vars-empty").classList.toggle("hidden",visible > 0);
  });
  document.getElementById("vars-reset").onclick = function () {
    if (!window.confirm("Вернуть все адреса, интерфейсы и параметры к значениям по умолчанию?")) return;
    VAR_DEFS.forEach(function (def) { vars[def[0]] = def[2]; }); writeStore(STORE.vars,vars); renderVars(); render(); toast("Вариант сброшен");
  };

  var scriptNode = document.getElementById("script-node");
  scriptNode.innerHTML = NODES.map(function (node) { return '<option value="'+node+'"'+(node === "HQ-SRV"?" selected":"")+'>'+node+"</option>"; }).join("");
  scriptNode.onchange = buildScript;
  document.getElementById("script-copy").onclick = function () { copyText(document.getElementById("script-out").textContent+"\n",this); };
  document.getElementById("script-download").onclick = function () {
    var blob = new Blob([document.getElementById("script-out").textContent+"\n"],{type:"text/x-shellscript;charset=utf-8"});
    var link = document.createElement("a"); link.href = URL.createObjectURL(blob); link.download = scriptNode.value.toLowerCase()+"-m2m3.sh"; document.body.appendChild(link); link.click(); link.remove();
    setTimeout(function () { URL.revokeObjectURL(link.href); },1000); toast("Файл скрипта подготовлен");
  };

  document.addEventListener("keydown",function (event) {
    var typing = /INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName) || document.activeElement.isContentEditable;
    if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "k") { event.preventDefault(); document.querySelectorAll("dialog[open]").forEach(function (d) { d.close(); }); document.getElementById("search").focus(); return; }
    if (!typing && event.key === "/") { event.preventDefault(); document.getElementById("search").focus(); return; }
    if (!typing && event.key === "?") { event.preventDefault(); openDialog("help-dialog"); return; }
    if (event.key === "Escape") closeSidebar();
  });

  var nodeOptions = NODES.map(function (node) { return '<option value="'+node+'">'+node+"</option>"; }).join("");
  document.getElementById("node-filter-m2").insertAdjacentHTML("beforeend",nodeOptions);
  document.getElementById("node-filter-m3").insertAdjacentHTML("beforeend",nodeOptions);
  renderVars(); render();

  var hashTask = taskById(location.hash.slice(1));
  if (hashTask) goToTask(hashTask.id);
})();
