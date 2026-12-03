const stage = document.querySelector('#stage');
const dialog = document.querySelector('#resolve');
const notice = document.querySelector('#notice');
const login = '/account?next=' + encodeURIComponent('/apps/clocktower-quiz/');
const tabs = {papers:'试卷册', history:'我的答卷', peers:'团友批改'};
const verdicts = {correct:'✓ 正确', revise:'△ 待商榷', comment:'✎ 批注'};
const esc = value => String(value ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
let catalog, tab = 'papers', current, selectedReviewer, marks = [], list = [], target, busy = false;
let focusStage = false;
function time(value) {
  const parts = new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Shanghai',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).format(new Date(value));
  return parts;
}
const archiveName = run => run.title + (run.title.endsWith('试卷') ? '' : '试卷') + ' · ' + time(run.submitted);
const typeName = q => q.type === 'short' ? '简答题' : q.type === 'fill' ? '填空题' : q.type === 'boolean' ? '判断题' : q.multiple ? '多选题' : '单选题';
function setStage(html) {
  stage.innerHTML = html;
  focusStage = true;
  window.scrollTo(0,0);
}
async function api(params = {}, body) {
  const headers = catalog?.actor ? {'x-quiz-account':catalog.actor.id} : {};
  if (body) headers['content-type'] = 'application/json';
  const res = await fetch('/site-api/api/clocktower?' + new URLSearchParams(params), {
    method:body ? 'POST':'GET',headers,cache:'no-store',credentials:'same-origin',
    body:body ? JSON.stringify(body) : undefined
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw Object.assign(new Error(res.status === 403 ? '账号或权限已变化，请刷新页面。' : data.error || '请求失败，请重试。'),{status:res.status});
  return data;
}
async function perform(fn) {
  if (busy) return;
  busy = true;
  stage.inert = true;
  dialog.inert = true;
  notice.replaceChildren();
  try { await fn(); }
  catch (e) {
    if (e.status === 401 || e.status === 403) {
      if (dialog.open) dialog.close();
      clearSession();
      shelf();
    }
    if (dialog.open) dialog.close();
    if (stage.querySelector('[role=status]')) {
      setStage('<section class="exercise"><h2>试卷册未能打开</h2><button data-retry>重新加载</button></section>');
    }
    if (e.status !== 401) notice.textContent = e.message || '连接失败，请重试。';
  } finally {
    busy = false; stage.inert = false; dialog.inert = false;
    if (focusStage && !dialog.open) stage.focus({preventScroll:true});
    if (dialog.open) dialog.querySelector('button')?.focus();
    focusStage = false;
  }
}
function clearSession() {
  catalog = null; current = null; list = []; marks = []; selectedReviewer = null; tab = 'papers';
  document.querySelector('#account').textContent = '登录';
  document.querySelector('#account').href = login;
}
async function home(next = 'papers') {
  catalog = await api();
  document.querySelector('#account').textContent = catalog.actor.name;
  document.querySelector('#account').href = '/account';
  current = null;
  tab = next;
  await showTab(next);
}
function shelf(content) {
  const guest = !catalog;
  const nav = Object.entries(tabs).map(([key,label]) =>
    `<button data-tab="${key}" aria-current="${key === tab ? 'page':'false'}" ${guest ? 'disabled':''}>${label}</button>`).join('');
  setStage(`<section class="spread"><aside class="cover">
      <div class="plate" aria-hidden="true"></div><div class="cover-type"><span class="rule"></span>
      <h1>血染<span>·</span><br>多邻国</h1></div>
      <a class="credit" href="https://www.metmuseum.org/art/collection/search/371707" target="_blank" rel="noreferrer">《巴黎钟楼》 · Charles Meryon ↗</a>
    </aside><div class="shelf"><nav aria-label="试卷导航">${nav}</nav>
      <div class="shelf-body">${content || `<div class="empty"><img src="./icon.svg" alt=""><h2>登录后翻开试卷</h2><p>用站内账号保存答题进度和红笔批注。</p><a class="primary" href="${login}">登录账号 <b>→</b></a></div>`}</div>
    </div></section>`);
}
function row(title, meta, attr, value, arrow = '→') {
  return `<button class="row" ${attr}="${esc(value)}"><span><strong>${esc(title)}</strong><small>${esc(meta)}</small></span><b aria-hidden="true">${arrow}</b></button>`;
}
async function showTab(key, append = false) {
  if (!Object.hasOwn(tabs,key)) return;
  tab = key;
  if (key === 'papers') {
    const rows = catalog.papers.map((p,i) => row(p.title,`第 ${i+1} 册　·　${p.total} 题`,'data-paper',i)).join('');
    shelf(`<div class="heading"><h2>试卷册</h2><small>${catalog.papers.length} 套</small></div>
      ${catalog.active ? `<p class="active">未交卷 · ${esc(catalog.active.title)}　${catalog.active.done}/${catalog.active.total} 题已保存</p>` : ''}
      ${rows || '<p class="quiet">还没有试卷。题目入册后，就可以从这里开始。</p>'}
      ${catalog.actor.admin ? '<label class="import">＋ 导入试卷（JSON）<input type="file" id="import" accept=".json,application/json"></label>' : ''}`);
  } else {
    const page = await api({view:key,offset:append ? list.length : 0});
    list = append ? list.concat(page.rows) : page.rows;
    const rows = list.map(r => row(archiveName(r),[key === 'peers' ? r.author : '',`作答 ${r.done}/${r.total} 题`,key === 'history' ? `${r.reviews} 人批改` : r.marked ? '已留批注' : '可批改'].filter(Boolean).join(' · '),'data-run',r.id)).join('');
    shelf(`<div class="heading"><h2>${tabs[key]}</h2></div>${rows || `<p class="quiet">${key === 'history' ? '交卷后，你的答卷会保存在这里。' : '还没有团友交卷。'}</p>`}${page.more ? '<button data-more>加载更多</button>' : ''}`);
  }
}
async function choose(index) {
  const id = catalog.papers[index].id;
  catalog = await api();
  target = catalog.papers.find(p => p.id === id);
  if (!target) return showTab('papers');
  if (!catalog.active) return start();
  const old = catalog.active;
  dialog.innerHTML = `<h2 id="dialog-title">还有一份未交的答卷</h2><p>《${esc(old.title)}》已保存 ${old.done} / ${old.total} 题。</p>
    <p>本次选择《${esc(target.title)}》</p>
    <button class="primary" data-resolve="continue">继续原答卷</button>
    <button data-resolve="submit">交卷留档，再开所选试卷</button>
    <button class="danger" data-resolve="discard">舍弃原答卷，再开所选试卷</button>
    <button class="subtle" data-cancel>返回试卷册</button>`;
  dialog.showModal();
}
async function start(resolve) {
  const result = await api({}, {action:'start',paper:target.id,previous:catalog.active?.id ?? null,resolve});
  if (dialog.open) dialog.close();
  await openRun(result.id);
}
async function openRun(id) {
  current = await api({view:'run',id});
  marks = []; selectedReviewer = null;
  if (!current.run.submitted) {
    const r = current.run;
    let index = r.answers.length;
    try {
      const saved = sessionStorage.getItem('quiz-position-' + r.id);
      if (saved !== null && Number.isInteger(Number(saved))) index = Math.max(0,Math.min(index,Number(saved)));
    } catch { /* Storage can be disabled in private browsing. */ }
    exercise(index);
  }
  else {
    if (current.run.owner !== catalog.actor.id) await loadReview(catalog.actor.id);
    else archive();
  }
}
function instructions(run, expanded = false) {
  return run.instructions ? `<details class="paper-notes" ${expanded ? 'open' : ''}><summary>试卷说明</summary><p>${esc(run.instructions)}</p></details>` : '';
}
function answeredCount(run) {
  return run.answers.filter(value => value !== '').length;
}
function exercise(i, previousDone = current.run.answers.length) {
  const r = current.run, q = r.questions[i], total = r.questions.length, done = r.answers.length;
  const saved = r.answers[i], thought = r.thoughts?.[i] || '';
  try { sessionStorage.setItem('quiz-position-' + r.id,String(i)); } catch { /* Optional position bookmark. */ }
  const previousButton = i > 0 ? '<button type="button" class="subtle" data-previous>← 上一题</button>' : '';
  const form = q ? `<form id="answer" data-question="${i}"><p class="kind">${typeName(q)}</p><h1>${esc(q.prompt)}</h1>
    ${q.type === 'short' ? '<textarea name="words" aria-label="简答内容" placeholder="写下你的答案…" maxlength="8000" required></textarea>' :
    q.type === 'fill' ? '<label class="fill">填写答案<input name="words" maxlength="8000" required autocomplete="off"></label>' :
    `<fieldset aria-label="答案选项">${q.options.map((v,n) => `<label class="option"><input type="${q.multiple?'checkbox':'radio'}" name="option" value="${n}" ${Array.isArray(saved) && saved.includes(n) ? 'checked' : ''}><span class="letter">${String.fromCharCode(65+n)}</span><span>${esc(v)}</span><b aria-hidden="true">✓</b></label>`).join('')}</fieldset>`}
    <footer>${previousButton}<div class="answer-actions"><button type="button" data-skip>留空并继续</button><button type="submit" class="primary" ${saved?.length ? '' : 'disabled'}>保存并继续 →</button></div></footer>
    <details class="reasoning" ${thought ? 'open' : ''}><summary>写下思考过程（选填）</summary><textarea name="thought" maxlength="4000" aria-label="思考过程" placeholder="你是怎么判断的？">${esc(thought)}</textarea></details></form>` :
    `<div class="finished"><img src="./icon.svg" alt=""><h1>可以交卷了。</h1><p>已作答 ${answeredCount(r)} 题，留空 ${total - answeredCount(r)} 题。交卷后，团友就可以为你批红。</p>${previousButton} <button class="primary" data-submit>交卷留档 →</button></div>`;
  setStage(`<article class="exercise"><div class="exercise-top"><button class="subtle" data-back>← 试卷册</button><strong>${esc(r.title)}</strong></div>
    <div class="meter"><div class="track" role="progressbar" aria-label="答题进度" aria-valuemin="0" aria-valuemax="${total}" aria-valuenow="${done}"><i style="--before:${previousDone / total};--after:${done / total}"></i></div><small>${done} / ${total}</small></div>
    ${instructions(r, i === 0)}
    ${q ? `<div class="folio">第 ${i+1} 题</div>` : ''}${form}</article>`);
  if (q && (q.type === 'short' || q.type === 'fill')) stage.querySelector('[name="words"]').value = saved ?? '';
}
function answerValue(form) {
  const data = new FormData(form);
  return data.has('words') ? String(data.get('words')).trim() : data.getAll('option').map(Number);
}
async function persistAnswer(form, skip, leave) {
  const r = current.run, index = Number(form.dataset.question);
  const value = answerValue(form);
  const answer = skip || !value.length ? '' : value;
  const thought = form.elements.thought.value.trim();
  const previousAnswer = r.answers[index], previousThought = r.thoughts[index] ?? '';
  if (leave && previousAnswer === undefined && answer === '' && !thought) return;
  if (JSON.stringify(previousAnswer) === JSON.stringify(answer) && previousThought === thought) return;
  await api({}, {action:'answer',id:r.id,question:index,answer,thought,previousAnswer,previousThought});
  r.answers[index] = answer;
  if (thought) r.thoughts[index] = thought;
  else delete r.thoughts[index];
}
async function turnQuestion(form, direction, skip = false) {
  const previousDone = current.run.answers.length;
  const i = form ? Number(form.dataset.question) : previousDone;
  if (form) await persistAnswer(form,skip,direction < 0);
  exercise(i + direction,previousDone);
}
async function loadReview(id) {
  const result = await api({view:'review',id:current.run.id,reviewer:id});
  selectedReviewer = id; marks = result.marks;
  archive();
}
function archive() {
  const {run:r,reviewers} = current;
  const own = r.owner === catalog.actor.id;
  const reviewersNav = reviewers.map(v => `<button class="reviewer" data-reviewer="${esc(v.reviewer)}" aria-pressed="${selectedReviewer === v.reviewer}">${esc(v.nickname)} · ${v.done === r.questions.length ? '已批完' : '批改中'} ${v.done}/${r.questions.length}</button>`).join('');
  const items = r.questions.map((q,i) => {
    const a = r.answers[i];
    const written = a === undefined ? '未作答' : a === '' ? '已留空' : typeof a === 'string' ? a : a.map(n => q.options[n]).join('、');
    const notes = marks.filter(m => m.question === i).map(m => `<div class="ink"><strong>${verdicts[m.verdict]}</strong> ${esc(m.note)}<small>${time(m.written)}</small></div>`).join('');
    return `<section class="sheet-item"><p class="kind">${i+1} / ${typeName(q)}</p><h3>${esc(q.prompt)}</h3>
      ${!q.options.length ? '' : `<ol type="A" class="printed-options">${q.options.map(v=>`<li>${esc(v)}</li>`).join('')}</ol>`}
      <p class="written"><small>作答</small>${esc(written)}</p>
      ${r.thoughts?.[i] ? `<p class="written thought"><small>思考过程</small>${esc(r.thoughts[i])}</p>` : ''}${notes}
      ${own ? '' : `<details><summary>✎ ${notes ? '追加' : '写'}批注</summary><form data-annotation="${i}">
      <label>红笔标记<select name="verdict"><option value="comment">批注</option><option value="correct">✓ 正确</option><option value="revise">△ 待商榷</option></select></label>
      <textarea name="note" maxlength="4000" aria-label="第 ${i+1} 题批注" placeholder="写下批改意见…"></textarea>
      <button class="primary">保存批注</button></form></details>`}</section>`;
  }).join('');
  setStage(`<article class="archive"><button class="subtle" data-back>← ${own?'我的答卷':'团友批改'}</button>
    <div class="archive-head"><span class="stamp">已交卷</span><h1>${esc(archiveName(r))}</h1><p>作答 ${answeredCount(r)} / ${r.questions.length} 题</p></div>
    ${instructions(r)}
    ${own ? `<section class="reviews"><h2>红笔批改</h2>${reviewersNav || '<p>还没有团友批改这份答卷。</p>'}</section>` : ''}
    ${items}</article>`);
}
async function saveMark(form) {
  const data = new FormData(form), index = Number(form.dataset.annotation), note = String(data.get('note')).trim();
  if (data.get('verdict') === 'comment' && !note) { form.elements.note.focus(); throw new Error('请填写批注，或选择正确、待商榷。'); }
  const payload = {action:'mark',id:current.run.id,question:index,verdict:data.get('verdict'),note};
  const signature = JSON.stringify(payload);
  if (form.dataset.pending !== signature) {
    form.dataset.pending = signature;
    form.dataset.key = crypto.randomUUID();
  }
  await api({}, {...payload,key:form.dataset.key});
  await loadReview(catalog.actor.id);
  const section = stage.querySelectorAll('.sheet-item')[index];
  section.scrollIntoView({block:'center'});
}
stage.addEventListener('input', e => {
  const form = e.target.closest('#answer');
  if (form) form.querySelector('button[type="submit"]').disabled = !answerValue(form).length;
});
stage.addEventListener('change', e => {
  if (e.target.id !== 'import' || !e.target.files.length) return;
  const file = e.target.files[0];
  e.target.value = '';
  perform(async () => {
    if (file.size > 1000000) throw new Error('试卷文件须小于 1 MB');
    let paper;
    try { paper = JSON.parse((await file.text()).replace(/^\uFEFF/,'')); }
    catch { throw new Error('试卷 JSON 格式有误'); }
    await api({}, {action:'import',source:file.name,paper});
    await home();
  });
});
stage.addEventListener('submit', e => {
  e.preventDefault();
  perform(() => e.target.id === 'answer' ? turnQuestion(e.target,1) : saveMark(e.target));
});
stage.addEventListener('click', e => {
  const b = e.target.closest('button');
  if (b?.hasAttribute('data-skip')) return perform(() => turnQuestion(b.form,1,true));
  if (b?.hasAttribute('data-previous')) return perform(() => turnQuestion(b.form,-1));
  if (!b || b.closest('form')) return;
  perform(async () => {
    if (b.hasAttribute('data-retry')) return home();
    if (b.hasAttribute('data-back')) {
      const form = stage.querySelector('#answer');
      if (form) await persistAnswer(form,false,true);
      return home(current?.run.submitted ? (current.run.owner === catalog.actor.id ? 'history':'peers') : 'papers');
    }
    if (b.dataset.tab) return showTab(b.dataset.tab);
    if (b.hasAttribute('data-paper')) return choose(Number(b.dataset.paper));
    if (b.dataset.run) return openRun(b.dataset.run);
    if (b.dataset.reviewer) return loadReview(b.dataset.reviewer);
    if (b.hasAttribute('data-more')) return showTab(tab,true);
    if (b.hasAttribute('data-submit')) {
      const {id} = await api({}, {action:'submit',id:current.run.id});
      await openRun(id);
    }
  });
});
dialog.addEventListener('click', e => {
  if (e.target.hasAttribute('data-cancel')) dialog.close();
  if (e.target.dataset.resolve) perform(() => start(e.target.dataset.resolve));
});
window.addEventListener('pageshow', e => { if (e.persisted) location.reload(); });
perform(() => home());
