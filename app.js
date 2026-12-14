// ============================================================================
// APP.JS — Интерактивная платформа подготовки к защите ПР №6
// (Имитационное моделирование, нотация EPC и БП «Симулятор»)
// ============================================================================

(function () {
  'use strict';

  // --------------------------------------------------------------------------
  // ГЛОБАЛЬНОЕ СОСТОЯНИЕ (STATE)
  // --------------------------------------------------------------------------
  const state = {
    activeTab: 'cheatsheet',
    answerMode: localStorage.getItem('sa_pr6_mode') || 'strict', // 'strict', 'draft', 'chicken'
    activeGroup: 'all', // 'all', 'im', 'epc', 'objects', 'props', 'sim', 'analysis'
    searchQuery: '',
    learnedQuestions: new Set(JSON.parse(localStorage.getItem('sa_pr6_learned') || '[]')),

    // Флэш-карты
    flashcards: [...(window.APP_DATA ? window.APP_DATA.flashcards : [])],
    currentCardIndex: 0,
    isCardFlipped: false,
    knownCards: new Set(JSON.parse(localStorage.getItem('sa_pr6_known_cards') || '[]')),

    // Тестирование
    quizIndex: 0,
    quizScore: 0,
    selectedOption: null,
    isAnswered: false,

    // Лаборатория распределений
    activeDist: 'periodic' // 'periodic', 'uniform', 'normal', 'fading', 'growth'
  };

  // --------------------------------------------------------------------------
  // MARKDOWN ПАРСЕР (с поддержкой таблиц и заголовков h4)
  // --------------------------------------------------------------------------
  function formatInline(text) {
    return text
      .replace(/\*\*(.*?)\*\*/g, '<strong class="font-bold text-slate-900 dark:text-white">$1</strong>')
      .replace(/\*(.*?)\*/g, '<em class="italic">$1</em>')
      .replace(/`([^`]+)`/g, '<code class="px-1.5 py-0.5 rounded text-xs font-mono bg-slate-100 dark:bg-slate-700/80 text-indigo-600 dark:text-indigo-400 font-semibold border border-slate-200 dark:border-slate-600">$1</code>');
  }

  function parseMarkdown(mdText) {
    if (!mdText) return '';
    const lines = mdText.split('\n');
    let res = [];
    let inUl = false;
    let inOl = false;
    let i = 0;

    function closeLists() {
      if (inUl) { res.push('</ul>'); inUl = false; }
      if (inOl) { res.push('</ol>'); inOl = false; }
    }

    while (i < lines.length) {
      const rawLine = lines[i];
      const line = rawLine.trim();

      // Проверка на Markdown-таблицу
      if (line.startsWith('|') && line.endsWith('|') && i + 1 < lines.length && lines[i + 1].trim().startsWith('|') && lines[i + 1].includes('---')) {
        closeLists();
        const headers = line.slice(1, -1).split('|').map(c => c.trim());
        i += 2; // пропускаем заголовок и разделитель
        const rows = [];
        while (i < lines.length && lines[i].trim().startsWith('|') && lines[i].trim().endsWith('|')) {
          rows.push(lines[i].trim().slice(1, -1).split('|').map(c => c.trim()));
          i++;
        }
        let tableHtml = '<div class="overflow-x-auto my-3 rounded-lg border border-slate-200 dark:border-slate-700"><table class="w-full text-left text-xs md:text-sm border-collapse">';
        tableHtml += '<thead class="bg-slate-100 dark:bg-slate-800/90 text-slate-800 dark:text-slate-200"><tr>';
        headers.forEach(h => {
          tableHtml += `<th class="px-3 py-2 font-bold border-b border-slate-200 dark:border-slate-700">${formatInline(h)}</th>`;
        });
        tableHtml += '</tr></thead><tbody class="divide-y divide-slate-200 dark:divide-slate-700 bg-white/70 dark:bg-slate-900/40">';
        rows.forEach(r => {
          tableHtml += '<tr>';
          r.forEach(cell => {
            tableHtml += `<td class="px-3 py-2 align-top text-slate-700 dark:text-slate-300 leading-relaxed">${formatInline(cell)}</td>`;
          });
          tableHtml += '</tr>';
        });
        tableHtml += '</tbody></table></div>';
        res.push(tableHtml);
        continue;
      }

      if (line.startsWith('#### ')) {
        closeLists();
        res.push(`<h5 class="text-sm font-extrabold text-indigo-700 dark:text-indigo-300 mt-3.5 mb-1">${formatInline(line.slice(5))}</h5>`);
      } else if (line.startsWith('### ')) {
        closeLists();
        res.push(`<h4 class="text-sm md:text-base font-bold text-slate-800 dark:text-slate-200 mt-3.5 mb-1.5">${formatInline(line.slice(4))}</h4>`);
      } else if (line.startsWith('## ')) {
        closeLists();
        res.push(`<h3 class="text-base font-bold text-slate-900 dark:text-white mt-4 mb-2">${formatInline(line.slice(3))}</h3>`);
      } else if (line.startsWith('> ')) {
        closeLists();
        res.push(`<div class="my-2 p-2.5 bg-amber-50 dark:bg-amber-950/40 border-l-4 border-amber-500 rounded-r text-xs text-amber-900 dark:text-amber-200 leading-relaxed">${formatInline(line.slice(2))}</div>`);
      } else if (line.startsWith('* ') || line.startsWith('- ') || line.startsWith('• ')) {
        if (inOl) { res.push('</ol>'); inOl = false; }
        if (!inUl) {
          res.push('<ul class="list-disc list-inside space-y-1.5 my-2 text-slate-700 dark:text-slate-300">');
          inUl = true;
        }
        res.push(`<li class="leading-relaxed pl-1">${formatInline(line.substring(2))}</li>`);
      } else if (/^\d+\.\s/.test(line)) {
        if (inUl) { res.push('</ul>'); inUl = false; }
        if (!inOl) {
          res.push('<ol class="list-decimal list-inside space-y-1.5 my-2 text-slate-700 dark:text-slate-300">');
          inOl = true;
        }
        res.push(`<li class="leading-relaxed pl-1">${formatInline(line.replace(/^\d+\.\s/, ''))}</li>`);
      } else {
        closeLists();
        if (line.length > 0) {
          res.push(`<p class="leading-relaxed my-1.5 text-slate-700 dark:text-slate-300">${formatInline(line)}</p>`);
        }
      }
      i++;
    }

    closeLists();
    return res.join('\n');
  }

  // --------------------------------------------------------------------------
  // ТЕМА (DARK / LIGHT)
  // --------------------------------------------------------------------------
  function initTheme() {
    const themeBtn = document.getElementById('theme-toggle');
    const isDark = localStorage.getItem('sa_theme') === 'dark' ||
                   (!localStorage.getItem('sa_theme') && window.matchMedia('(prefers-color-scheme: dark)').matches);

    if (isDark) {
      document.documentElement.classList.add('dark');
    } else {
      document.documentElement.classList.remove('dark');
    }

    if (themeBtn) {
      themeBtn.addEventListener('click', () => {
        const currentlyDark = document.documentElement.classList.toggle('dark');
        localStorage.setItem('sa_theme', currentlyDark ? 'dark' : 'light');
      });
    }
  }

  // --------------------------------------------------------------------------
  // НАВИГАЦИЯ ПО ВКЛАДКАМ (TABS)
  // --------------------------------------------------------------------------
  function initTabs() {
    document.querySelectorAll('[data-tab-target]').forEach(btn => {
      btn.addEventListener('click', () => switchTab(btn.dataset.tabTarget));
    });
  }

  function switchTab(tabId) {
    state.activeTab = tabId;

    document.querySelectorAll('.tab-pane').forEach(pane => {
      pane.classList.add('hidden');
      pane.classList.remove('active');
    });

    const targetPane = document.getElementById(`tab-${tabId}`);
    if (targetPane) {
      targetPane.classList.remove('hidden');
      targetPane.classList.add('active');
    }

    document.querySelectorAll('[data-tab-target]').forEach(btn => {
      if (btn.dataset.tabTarget === tabId) {
        btn.classList.add('active', 'border-indigo-600', 'text-indigo-600', 'dark:border-indigo-400', 'dark:text-indigo-400');
        btn.classList.remove('border-transparent', 'text-slate-500', 'hover:text-slate-700', 'dark:text-slate-400');
      } else {
        btn.classList.remove('active', 'border-indigo-600', 'text-indigo-600', 'dark:border-indigo-400', 'dark:text-indigo-400');
        btn.classList.add('border-transparent', 'text-slate-500', 'hover:text-slate-700', 'dark:text-slate-400');
      }
    });

    if (tabId === 'theory') {
      renderTheory();
    } else if (tabId === 'calculators') {
      renderDistributionSim();
      renderEpcRules();
    } else if (tabId === 'flashcards') {
      renderFlashcard();
    } else if (tabId === 'quiz') {
      renderQuiz();
    }

    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  // --------------------------------------------------------------------------
  // РЕЖИМЫ ОТВЕТОВ (STRICT vs DRAFT vs CHICKEN)
  // --------------------------------------------------------------------------
  function initAnswerMode() {
    document.getElementById('btn-mode-strict')?.addEventListener('click', () => setAnswerMode('strict'));
    document.getElementById('btn-mode-draft')?.addEventListener('click', () => setAnswerMode('draft'));
    document.getElementById('btn-mode-chicken')?.addEventListener('click', () => setAnswerMode('chicken'));
    updateAnswerModeUI();
  }

  function setAnswerMode(mode) {
    state.answerMode = mode;
    localStorage.setItem('sa_pr6_mode', mode);
    updateAnswerModeUI();
    renderQuestions();
  }

  function updateAnswerModeUI() {
    const btnStrict = document.getElementById('btn-mode-strict');
    const btnDraft = document.getElementById('btn-mode-draft');
    const btnChicken = document.getElementById('btn-mode-chicken');

    const activeClasses = ['bg-white', 'dark:bg-slate-800', 'text-indigo-600', 'dark:text-indigo-400', 'shadow-sm', 'font-bold', 'border', 'border-indigo-200/50', 'dark:border-indigo-500/30'];
    const activeChickenClasses = ['bg-amber-100', 'dark:bg-amber-900/60', 'text-amber-900', 'dark:text-amber-200', 'shadow-sm', 'font-bold', 'border', 'border-amber-300', 'dark:border-amber-700'];
    const inactiveClasses = ['text-slate-600', 'dark:text-slate-400', 'hover:text-slate-900', 'dark:hover:text-white', 'border', 'border-transparent', 'font-medium'];

    [btnStrict, btnDraft, btnChicken].forEach(btn => {
      if (!btn) return;
      btn.classList.remove(...activeClasses, ...activeChickenClasses, ...inactiveClasses);
    });

    if (state.answerMode === 'chicken') {
      btnChicken?.classList.add(...activeChickenClasses);
      btnStrict?.classList.add(...inactiveClasses);
      btnDraft?.classList.add(...inactiveClasses);
    } else if (state.answerMode === 'draft') {
      btnDraft?.classList.add(...activeClasses);
      btnStrict?.classList.add(...inactiveClasses);
      btnChicken?.classList.add(...inactiveClasses);
    } else {
      btnStrict?.classList.add(...activeClasses);
      btnDraft?.classList.add(...inactiveClasses);
      btnChicken?.classList.add(...inactiveClasses);
    }
  }

  // --------------------------------------------------------------------------
  // ФИЛЬТР ПО КАТЕГОРИЯМ ВОПРОСОВ
  // --------------------------------------------------------------------------
  function initCategoryFilter() {
    document.querySelectorAll('.cat-filter-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        state.activeGroup = btn.dataset.group;
        updateCategoryFilterUI();
        renderQuestions();
      });
    });
  }

  function updateCategoryFilterUI() {
    document.querySelectorAll('.cat-filter-btn').forEach(btn => {
      if (btn.dataset.group === state.activeGroup) {
        btn.className = 'cat-filter-btn px-3 py-1.5 rounded-lg font-bold bg-indigo-600 text-white shadow-xs transition';
      } else {
        btn.className = 'cat-filter-btn px-3 py-1.5 rounded-lg font-medium bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-700 hover:bg-indigo-50 dark:hover:bg-slate-700 transition';
      }
    });
  }

  // --------------------------------------------------------------------------
  // ВОПРОСЫ (CHEATSHEET)
  // --------------------------------------------------------------------------
  function getFilteredQuestions() {
    if (!window.APP_DATA) return [];
    const query = state.searchQuery.toLowerCase().trim();
    const mode = state.answerMode;

    return window.APP_DATA.questions.filter(q => {
      if (state.activeGroup !== 'all' && q.group !== state.activeGroup) return false;
      if (!query) return true;
      const activeText = mode === 'chicken' ? q.chickenAnswer : (mode === 'draft' ? q.draftAnswer : q.strictAnswer);
      return (
        String(q.id) === query ||
        q.title.toLowerCase().includes(query) ||
        activeText.toLowerCase().includes(query) ||
        q.strictAnswer.toLowerCase().includes(query) ||
        (q.oralDefense && q.oralDefense.toLowerCase().includes(query)) ||
        (q.category && q.category.toLowerCase().includes(query))
      );
    });
  }

  function renderQuickIndex(list) {
    const container = document.getElementById('quick-index-pills');
    if (!container) return;

    container.innerHTML = list.map(q => {
      const isLearned = state.learnedQuestions.has(q.id);
      return `
        <a href="#question-${q.id}" class="px-2 py-1 rounded-md text-[11px] font-semibold transition flex items-center gap-1 ${
          isLearned
            ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300'
            : 'bg-white dark:bg-slate-700 text-slate-700 dark:text-slate-200 hover:bg-indigo-50 dark:hover:bg-slate-600 border border-slate-200 dark:border-slate-600'
        }">
          <span>№${q.id}</span>
          ${isLearned ? '<span class="text-[10px]">✓</span>' : ''}
        </a>
      `;
    }).join('');
  }

  function renderQuestions() {
    const container = document.getElementById('questions-container');
    if (!container || !window.APP_DATA) return;

    const filtered = getFilteredQuestions();
    const mode = state.answerMode;

    renderQuickIndex(filtered);

    if (filtered.length === 0) {
      container.innerHTML = `
        <div class="text-center py-12 bg-white dark:bg-slate-800 rounded-xl border border-slate-200 dark:border-slate-700 text-slate-400">
          <p class="text-base font-semibold">Ничего не найдено по запросу «${state.searchQuery}»</p>
          <button id="reset-search-btn" class="mt-3 px-4 py-2 bg-indigo-600 text-white rounded-lg text-xs font-bold hover:bg-indigo-700 transition">
            Сбросить фильтры
          </button>
        </div>
      `;
      document.getElementById('reset-search-btn')?.addEventListener('click', () => {
        state.searchQuery = '';
        state.activeGroup = 'all';
        const input = document.getElementById('global-search');
        if (input) input.value = '';
        updateCategoryFilterUI();
        renderQuestions();
      });
      return;
    }

    container.innerHTML = filtered.map(q => {
      const isLearned = state.learnedQuestions.has(q.id);

      let mainAnswerText = q.strictAnswer;
      let modeBadge = `<span class="inline-flex items-center gap-1 text-[11px] font-semibold px-2 py-0.5 rounded-full bg-indigo-100 text-indigo-800 dark:bg-indigo-900/60 dark:text-indigo-300">🎯 Строго по файлу и справке</span>`;
      let boxColor = 'bg-indigo-50/70 dark:bg-indigo-950/30 border-l-4 border-indigo-500';

      if (mode === 'draft') {
        mainAnswerText = q.draftAnswer;
        modeBadge = `<span class="inline-flex items-center gap-1 text-[11px] font-semibold px-2 py-0.5 rounded-full bg-purple-100 text-purple-800 dark:bg-purple-900/60 dark:text-purple-300">📝 Основа (черновик)</span>`;
        boxColor = 'bg-purple-50/70 dark:bg-purple-950/30 border-l-4 border-purple-500';
      } else if (mode === 'chicken') {
        mainAnswerText = q.chickenAnswer;
        modeBadge = `<span class="inline-flex items-center gap-1 text-[11px] font-semibold px-2 py-0.5 rounded-full bg-amber-100 text-amber-900 dark:bg-amber-900/60 dark:text-amber-200">🐥 Вариант «Цыплёнок» (Блиц)</span>`;
        boxColor = 'bg-amber-50/70 dark:bg-amber-950/30 border-l-4 border-amber-500';
      }

      const formattedAnswer = parseMarkdown(mainAnswerText);

      return `
        <article class="bg-white dark:bg-slate-800 rounded-xl border ${isLearned ? 'border-emerald-400 dark:border-emerald-600 bg-emerald-50/15' : 'border-slate-200 dark:border-slate-700'} shadow-sm hover:shadow-md transition-all duration-200 p-5 md:p-6 scroll-mt-24" id="question-${q.id}">

          <!-- Header -->
          <header class="flex flex-wrap items-start justify-between gap-3 border-b border-slate-100 dark:border-slate-700/60 pb-4 mb-4">
            <div class="flex items-start gap-3 max-w-2xl">
              <span class="inline-flex items-center justify-center w-9 h-9 rounded-lg font-bold text-sm shrink-0 ${isLearned ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-900/50 dark:text-emerald-300' : 'bg-indigo-100 text-indigo-700 dark:bg-indigo-900/50 dark:text-indigo-300'}">
                ${q.id}
              </span>
              <div>
                <h3 class="text-base md:text-lg font-bold text-slate-900 dark:text-white leading-snug">${q.title}</h3>
                <span class="inline-block mt-1 text-xs font-semibold px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-700 text-slate-600 dark:text-slate-300">${q.category}</span>
              </div>
            </div>

            <!-- Action buttons -->
            <div class="flex items-center gap-2">
              <button data-speech-id="${q.id}" class="speech-btn flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg bg-slate-100 dark:bg-slate-700 hover:bg-slate-200 dark:hover:bg-slate-600 text-slate-700 dark:text-slate-200 transition" title="Озвучить ответ">
                <svg class="w-3.5 h-3.5 text-indigo-500" fill="currentColor" viewBox="0 0 24 24"><path d="M3 9v6h4l5 5V4L7 9H3zm13.5 3c0-1.77-1.02-3.29-2.5-4.03v8.05c1.48-.73 2.5-2.25 2.5-4.02z"/></svg>
                <span>Озвучить</span>
              </button>
              <button data-learn-id="${q.id}" class="learn-btn flex items-center gap-1 px-3 py-1.5 text-xs font-semibold rounded-lg ${isLearned ? 'bg-emerald-600 text-white shadow-xs' : 'bg-slate-100 dark:bg-slate-700 text-slate-600 dark:text-slate-300 hover:bg-emerald-50 hover:text-emerald-600'} transition">
                ${isLearned ? '✓ Выучено' : 'Отметить выученным'}
              </button>
            </div>
          </header>

          <!-- Answer Body -->
          <div class="mb-4 p-4 ${boxColor} rounded-r-xl">
            <div class="flex flex-wrap items-center justify-between gap-2 text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-300 mb-2">
              <span class="flex items-center gap-1.5">
                <span>📖</span>
                <span>Ответ к вопросу:</span>
              </span>
              ${modeBadge}
            </div>
            <div class="text-sm md:text-[15px] space-y-1.5">
              ${formattedAnswer}
            </div>
          </div>

          <!-- Oral defense speech box -->
          <div class="mb-3 p-3.5 bg-emerald-50/80 dark:bg-emerald-950/30 border-l-4 border-emerald-500 rounded-r-lg">
            <div class="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-emerald-800 dark:text-emerald-300 mb-1">
              <span>🗣️</span>
              <span>Как сказать на защите (кратко):</span>
            </div>
            <p class="text-xs md:text-sm text-slate-700 dark:text-slate-300 italic leading-relaxed">
              «${q.oralDefense}»
            </p>
          </div>

          <!-- Exam trap tip box -->
          <div class="p-3.5 bg-amber-50/80 dark:bg-amber-950/30 border-l-4 border-amber-400 rounded-r-lg">
            <div class="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-amber-800 dark:text-amber-300 mb-1">
              <span>💡</span>
              <span>На что обратит внимание преподаватель:</span>
            </div>
            <p class="text-xs md:text-sm text-slate-700 dark:text-slate-300 leading-relaxed">
              ${q.examTip}
            </p>
          </div>
        </article>
      `;
    }).join('');

    container.querySelectorAll('[data-learn-id]').forEach(btn => {
      btn.addEventListener('click', (e) => {
        const id = parseInt(e.currentTarget.dataset.learnId, 10);
        toggleLearned(id);
      });
    });

    container.querySelectorAll('[data-speech-id]').forEach(btn => {
      btn.addEventListener('click', (e) => {
        const id = parseInt(e.currentTarget.dataset.speechId, 10);
        speakQuestion(id);
      });
    });

    updateProgressHeader();
  }

  function toggleLearned(questionId) {
    if (state.learnedQuestions.has(questionId)) {
      state.learnedQuestions.delete(questionId);
    } else {
      state.learnedQuestions.add(questionId);
      if (typeof confetti === 'function') {
        confetti({ particleCount: 35, spread: 60, origin: { y: 0.8 } });
      }
    }
    localStorage.setItem('sa_pr6_learned', JSON.stringify(Array.from(state.learnedQuestions)));
    renderQuestions();
  }

  function updateProgressHeader() {
    const total = window.APP_DATA ? window.APP_DATA.questions.length : 33;
    const learned = state.learnedQuestions.size;
    const pct = Math.round((learned / total) * 100);

    const txt = document.getElementById('overall-progress-text');
    const bar = document.getElementById('overall-progress-bar');
    if (txt) txt.innerText = `${learned}/${total} вопросов изучено (${pct}%)`;
    if (bar) bar.style.width = `${pct}%`;
  }

  // --------------------------------------------------------------------------
  // ОЗВУЧИВАНИЕ (SPEECH SYNTHESIS)
  // --------------------------------------------------------------------------
  let currentUtterance = null;

  function speakQuestion(questionId) {
    if (!('speechSynthesis' in window)) {
      alert('Ваш браузер не поддерживает синтез речи Web Speech API.');
      return;
    }

    if (window.speechSynthesis.speaking) {
      window.speechSynthesis.cancel();
      updateSpeechButtons(null);
      return;
    }

    const q = window.APP_DATA.questions.find(item => item.id === questionId);
    if (!q) return;

    let textToSpeak = `${q.title}. `;
    if (state.answerMode === 'chicken') {
      textToSpeak += q.chickenAnswer;
    } else if (state.answerMode === 'draft') {
      textToSpeak += q.draftAnswer;
    } else {
      textToSpeak += q.strictAnswer;
    }
    textToSpeak = textToSpeak.replace(/[\*\#\`\>\|]/g, ' ').replace(/---+/g, ' ').replace(/\n+/g, '. ');

    currentUtterance = new SpeechSynthesisUtterance(textToSpeak);
    currentUtterance.lang = 'ru-RU';
    currentUtterance.rate = 1.05;
    currentUtterance.onend = () => updateSpeechButtons(null);
    currentUtterance.onerror = () => updateSpeechButtons(null);

    updateSpeechButtons(questionId);
    window.speechSynthesis.speak(currentUtterance);
  }

  function updateSpeechButtons(activeId) {
    document.querySelectorAll('[data-speech-id]').forEach(btn => {
      const id = parseInt(btn.dataset.speechId, 10);
      const span = btn.querySelector('span');
      if (id === activeId) {
        btn.classList.add('bg-indigo-600', 'text-white');
        btn.classList.remove('bg-slate-100', 'dark:bg-slate-700', 'text-slate-700', 'dark:text-slate-200');
        if (span) span.innerText = 'Стоп';
      } else {
        btn.classList.remove('bg-indigo-600', 'text-white');
        btn.classList.add('bg-slate-100', 'dark:bg-slate-700', 'text-slate-700', 'dark:text-slate-200');
        if (span) span.innerText = 'Озвучить';
      }
    });
  }

  // --------------------------------------------------------------------------
  // ПОИСК ПО ВОПРОСАМ
  // --------------------------------------------------------------------------
  function initSearch() {
    const searchInput = document.getElementById('global-search');
    if (searchInput) {
      searchInput.addEventListener('input', (e) => {
        state.searchQuery = e.target.value;
        if (state.activeTab !== 'cheatsheet') {
          switchTab('cheatsheet');
        }
        renderQuestions();
      });
    }
  }

  // --------------------------------------------------------------------------
  // ТЕОРЕТИЧЕСКИЙ СПРАВОЧНИК (TAB 2)
  // --------------------------------------------------------------------------
  function initTheorySearch() {
    const input = document.getElementById('theory-search');
    if (input) {
      input.addEventListener('input', (e) => renderTheory(e.target.value));
    }
  }

  function renderTheory(filter = '') {
    const container = document.getElementById('theory-container');
    if (!container || !window.APP_DATA) return;

    const q = filter.toLowerCase().trim();
    const sections = window.APP_DATA.theorySections.filter(s => {
      if (!q) return true;
      return s.title.toLowerCase().includes(q) || s.content.toLowerCase().includes(q);
    });

    if (sections.length === 0) {
      container.innerHTML = `<div class="p-8 text-center text-slate-400 bg-white dark:bg-slate-800 rounded-xl border border-slate-200 dark:border-slate-700">Ничего не найдено по запросу «${filter}».</div>`;
      return;
    }

    container.innerHTML = sections.map(sec => `
      <details class="group bg-white dark:bg-slate-800 rounded-xl border border-slate-200 dark:border-slate-700 shadow-xs overflow-hidden" open>
        <summary class="flex items-center justify-between gap-3 p-4 sm:p-5 cursor-pointer select-none hover:bg-slate-50 dark:hover:bg-slate-700/40 transition">
          <div class="flex items-center gap-3">
            <span class="px-2.5 py-1 rounded-md text-[11px] font-bold bg-indigo-100 dark:bg-indigo-900/50 text-indigo-700 dark:text-indigo-300 shrink-0">
              ${sec.badge}
            </span>
            <h3 class="text-sm md:text-base font-bold text-slate-900 dark:text-white">${sec.title}</h3>
          </div>
          <svg class="w-5 h-5 text-slate-400 transition-transform duration-200 group-open:rotate-180 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M19 9l-7 7-7-7"/>
          </svg>
        </summary>
        <div class="px-5 pb-5 pt-2 border-t border-slate-100 dark:border-slate-700/60 text-sm">
          ${parseMarkdown(sec.content)}
        </div>
      </details>
    `).join('');
  }

  // --------------------------------------------------------------------------
  // ЛАБОРАТОРИЯ 1: 5 РАСПРЕДЕЛЕНИЙ ГЕНЕРАТОРА ЗАДАЧ (TAB 3)
  // --------------------------------------------------------------------------
  const DIST_META = {
    periodic: {
      name: 'Периодически',
      color: '#38bdf8',
      desc: 'Задачи поступают через строго фиксированные равные интервалы времени. Используется для регулярных событий и отладки модели.',
      example: 'Конвейерная линия: новая деталь поступает строго каждые 5 минут; автоматический опрос сервера раз в 10 минут.'
    },
    uniform: {
      name: 'Равномерно',
      color: '#34d399',
      desc: 'Случайное равномерное распределение задач по всему периоду без выраженных пиков и спадов активности.',
      example: 'Стабильный поток документов в архив или заявок в внутреннюю техподдержку в течение рабочей смены.'
    },
    normal: {
      name: 'Нормально',
      color: '#a78bfa',
      desc: 'Случайное нормальное распределение с математическим ожиданием (пиком интенсивности) в центре временного периода.',
      example: 'Поток посетителей в библиотеку, банк или столовую с максимальной нагрузкой в середине дня (13:00–15:00).'
    },
    fading: {
      name: 'Случайный фединг (затухание)',
      color: '#fb923c',
      desc: 'Случайное нормальное распределение с максимумом интенсивности в самом начале периода и плавным затуханием к концу.',
      example: 'Наплыв клиентов сразу после открытия офиса/поликлиники утром; разбор ночных заказов интернет-магазина в начале смены.'
    },
    growth: {
      name: 'Случайный рост',
      color: '#f472b6',
      desc: 'Случайное нормальное распределение с максимумом интенсивности в конце временного периода.',
      example: 'Нарастающий поток покупателей в супермаркете вечером после работы; подача платёжек в банк перед закрытием дня.'
    }
  };

  function distDensity(type, t) {
    // t in [0, 1]
    if (type === 'periodic' || type === 'uniform') return 0.55;
    if (type === 'normal') return 0.1 + 0.85 * Math.exp(-Math.pow((t - 0.5) / 0.2, 2));
    if (type === 'fading') return 0.08 + 0.88 * Math.exp(-Math.pow(t / 0.36, 2));
    if (type === 'growth') return 0.08 + 0.88 * Math.exp(-Math.pow((1 - t) / 0.36, 2));
    return 0.5;
  }

  function sampleArrivals(type, count = 24) {
    const pts = [];
    if (type === 'periodic') {
      for (let i = 0; i < count; i++) {
        pts.push((i + 0.5) / count);
      }
      return pts;
    }
    // Rejection sampling from distDensity
    let guard = 0;
    while (pts.length < count && guard < 2000) {
      guard++;
      const t = Math.random();
      const y = Math.random();
      if (y <= distDensity(type, t)) {
        pts.push(t);
      }
    }
    return pts.sort((a, b) => a - b);
  }

  function initDistributionSim() {
    document.querySelectorAll('.dist-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        state.activeDist = btn.dataset.dist;
        updateDistButtons();
        renderDistributionSim();
      });
    });

    document.getElementById('dist-resample-btn')?.addEventListener('click', () => {
      renderDistributionSim();
    });
  }

  function updateDistButtons() {
    document.querySelectorAll('.dist-btn').forEach(btn => {
      if (btn.dataset.dist === state.activeDist) {
        btn.className = 'dist-btn px-2.5 py-1.5 rounded-md text-xs font-bold bg-white dark:bg-slate-800 text-indigo-600 dark:text-indigo-400 shadow-xs';
      } else {
        btn.className = 'dist-btn px-2.5 py-1.5 rounded-md text-xs font-medium text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white';
      }
    });
  }

  function renderDistributionSim() {
    const svg = document.getElementById('dist-svg-canvas');
    const expBox = document.getElementById('dist-explanation-box');
    if (!svg || !expBox) return;

    const type = state.activeDist;
    const meta = DIST_META[type];
    const x0 = 50, x1 = 640, yBase = 160, yTop = 28;
    const W = x1 - x0;
    const H = yBase - yTop;

    // Кривая плотности
    const steps = 60;
    let pathD = '';
    let areaD = `M ${x0} ${yBase}`;
    for (let s = 0; s <= steps; s++) {
      const t = s / steps;
      const x = x0 + t * W;
      const y = yBase - distDensity(type, t) * H;
      pathD += (s === 0 ? `M ${x.toFixed(1)} ${y.toFixed(1)}` : ` L ${x.toFixed(1)} ${y.toFixed(1)}`);
      areaD += ` L ${x.toFixed(1)} ${y.toFixed(1)}`;
    }
    areaD += ` L ${x1} ${yBase} Z`;

    // Точки поступления задач
    const arrivals = sampleArrivals(type, 26);
    const dotsSvg = arrivals.map(t => {
      const cx = (x0 + t * W).toFixed(1);
      return `<line x1="${cx}" y1="${yBase - 14}" x2="${cx}" y2="${yBase}" stroke="${meta.color}" stroke-width="2" opacity="0.85"/>
              <circle cx="${cx}" cy="${yBase - 16}" r="3" fill="${meta.color}"/>`;
    }).join('');

    // Оси времени 09:00 .. 19:00
    const timeLabels = ['09:00', '11:00', '13:00', '15:00', '17:00', '19:00'];
    const ticksSvg = timeLabels.map((lbl, idx) => {
      const tx = x0 + (idx / (timeLabels.length - 1)) * W;
      return `<line x1="${tx}" y1="${yBase}" x2="${tx}" y2="${yBase + 6}" stroke="#64748b" stroke-width="1"/>
              <text x="${tx}" y="${yBase + 22}" fill="#94a3b8" font-size="11" text-anchor="middle" font-family="JetBrains Mono, monospace">${lbl}</text>`;
    }).join('');

    svg.innerHTML = `
      <defs>
        <linearGradient id="distGrad" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stop-color="${meta.color}" stop-opacity="0.35"/>
          <stop offset="100%" stop-color="${meta.color}" stop-opacity="0.02"/>
        </linearGradient>
      </defs>
      <line x1="${x0}" y1="${yTop}" x2="${x0}" y2="${yBase}" stroke="#475569" stroke-width="1.5"/>
      <line x1="${x0}" y1="${yBase}" x2="${x1}" y2="${yBase}" stroke="#475569" stroke-width="1.5"/>
      <text x="16" y="${(yTop + yBase) / 2}" fill="#94a3b8" font-size="11" transform="rotate(-90 16 ${(yTop + yBase) / 2})" text-anchor="middle">Интенсивность</text>
      <path d="${areaD}" fill="url(#distGrad)"/>
      <path d="${pathD}" stroke="${meta.color}" stroke-width="3" fill="none" stroke-linecap="round"/>
      ${dotsSvg}
      ${ticksSvg}
      <text x="${x1}" y="20" fill="${meta.color}" font-size="12" font-weight="bold" text-anchor="end">${meta.name}</text>
    `;

    expBox.innerHTML = `
      <p class="font-bold text-white mb-1">${meta.name}</p>
      <p class="text-slate-300 mb-2">${meta.desc}</p>
      <p class="text-xs text-emerald-300"><strong>Экономический пример:</strong> ${meta.example}</p>
    `;
  }

  // --------------------------------------------------------------------------
  // ЛАБОРАТОРИЯ 2: ИНСПЕКТОР ПРАВИЛ EPC И ЛОВУШЕК БП СИМУЛЯТОР
  // --------------------------------------------------------------------------
  const EPC_RULES_DATA = [
    {
      title: 'Событие → XOR → две функции (EPC)',
      verdict: 'ЗАПРЕЩЕНО',
      ok: false,
      detail: 'По рис. 1.2 методички (с. 7): событие — пассивное состояние и должно вызывать однозначную реакцию. Принимать решение (XOR) может только Функция!'
    },
    {
      title: 'Событие → OR → две функции (EPC)',
      verdict: 'ЗАПРЕЩЕНО',
      ok: false,
      detail: 'По рис. 1.2 методички (с. 7): при связи события с функциями через OR непонятно, какие действия следует выполнять — оба или одно из них.'
    },
    {
      title: 'Событие → AND → две функции (EPC)',
      verdict: 'РАЗРЕШЕНО',
      ok: true,
      detail: 'Одно событие может однозначно инициировать параллельный запуск сразу нескольких функций через оператор И (AND).'
    },
    {
      title: 'Частичный пропуск событий в БП «Симулятор»',
      verdict: 'РАЗРЕШЕНО',
      ok: true,
      detail: 'На с. 11 методички явно сказано: «При построении модели в БП Симулятор в целях упрощения допускается частичный пропуск событий между функциями».'
    },
    {
      title: '«Выработка» = Завершённые / Созданные × 100%',
      verdict: 'ОШИБКА НА ЗАЩИТЕ',
      ok: false,
      detail: 'На рис. 2.6 создано 250 задач, выполнено 242, а Выработка = 4%! В БП Симулятор «Выработка» отражает общую производительность с учётом простоев и очередей (100% — нет проблем).'
    },
    {
      title: '«Регулятор» в БП Симулятор — это шлюз?',
      verdict: 'ОШИБКА НА ЗАЩИТЕ',
      ok: false,
      detail: 'Нет! По справке БП Симулятор «Регулятор» — это нормо-регулирующий документ (закон, методика, регламент), а логика ветвления задаётся свойствами И/ИЛИ самой Функции.'
    },
    {
      title: 'Два исполнителя на 1 функции без «Совместного выполнения»',
      verdict: 'ДЕЛЕГИРОВАНИЕ',
      ok: true,
      detail: 'Если «Совместное выполнение = Нет», задачу забирает любой свободный исполнитель (как Библиотекарь и Ассистент на рис. 2.8). Если «Да» — нужны оба одновременно.'
    },
    {
      title: '«Фильтр задач» оставлен пустым',
      verdict: 'ПРОПУСКАЕТ ВСЕ',
      ok: true,
      detail: 'Фильтр задач — это список генераторов задач. Если список пуст, через точку контроля или поток свободно проходят задачи от любых генераторов.'
    }
  ];

  function renderEpcRules() {
    const container = document.getElementById('epc-rules-matrix');
    if (!container) return;

    container.innerHTML = EPC_RULES_DATA.map((rule, idx) => `
      <details class="group bg-slate-50 dark:bg-slate-900/50 rounded-xl border border-slate-200 dark:border-slate-700 p-4 cursor-pointer transition hover:border-indigo-400">
        <summary class="flex items-center justify-between gap-2 list-none">
          <span class="text-xs md:text-sm font-bold text-slate-800 dark:text-slate-100">${idx + 1}. ${rule.title}</span>
          <span class="px-2 py-0.5 rounded text-[10px] font-extrabold uppercase shrink-0 ${
            rule.ok
              ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-900/60 dark:text-emerald-300'
              : 'bg-rose-100 text-rose-800 dark:bg-rose-900/60 dark:text-rose-300'
          }">${rule.verdict}</span>
        </summary>
        <p class="mt-3 pt-2.5 border-t border-slate-200 dark:border-slate-700 text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
          ${rule.detail}
        </p>
      </details>
    `).join('');
  }

  // --------------------------------------------------------------------------
  // ФЛЭШ-КАРТОЧКИ (TAB 4)
  // --------------------------------------------------------------------------
  function initFlashcards() {
    const card = document.getElementById('flashcard');
    card?.addEventListener('click', flipFlashcard);

    document.getElementById('fc-prev')?.addEventListener('click', () => navigateFlashcard(-1));
    document.getElementById('fc-next')?.addEventListener('click', () => navigateFlashcard(1));
    document.getElementById('fc-know')?.addEventListener('click', () => {
      const current = state.flashcards[state.currentCardIndex];
      if (current) {
        state.knownCards.add(current.id);
        localStorage.setItem('sa_pr6_known_cards', JSON.stringify(Array.from(state.knownCards)));
      }
      navigateFlashcard(1);
    });
    document.getElementById('fc-dont-know')?.addEventListener('click', () => {
      const current = state.flashcards[state.currentCardIndex];
      if (current) {
        state.knownCards.delete(current.id);
        localStorage.setItem('sa_pr6_known_cards', JSON.stringify(Array.from(state.knownCards)));
      }
      navigateFlashcard(1);
    });

    document.addEventListener('keydown', (e) => {
      if (state.activeTab !== 'flashcards') return;
      if (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA') return;
      if (e.code === 'Space') {
        e.preventDefault();
        flipFlashcard();
      } else if (e.code === 'ArrowRight') {
        navigateFlashcard(1);
      } else if (e.code === 'ArrowLeft') {
        navigateFlashcard(-1);
      }
    });
  }

  function flipFlashcard() {
    state.isCardFlipped = !state.isCardFlipped;
    const inner = document.getElementById('flashcard-inner');
    if (inner) {
      inner.classList.toggle('is-flipped', state.isCardFlipped);
    }
  }

  function navigateFlashcard(delta) {
    if (!state.flashcards.length) return;
    state.currentCardIndex = (state.currentCardIndex + delta + state.flashcards.length) % state.flashcards.length;
    state.isCardFlipped = false;
    renderFlashcard();
  }

  function renderFlashcard() {
    if (!state.flashcards.length) return;
    const card = state.flashcards[state.currentCardIndex];
    const inner = document.getElementById('flashcard-inner');
    if (inner) inner.classList.remove('is-flipped');

    const catEl = document.getElementById('flashcard-category');
    const frontEl = document.getElementById('flashcard-front');
    const backEl = document.getElementById('flashcard-back');
    const counterEl = document.getElementById('fc-counter');

    if (catEl) catEl.innerText = `${card.category}${state.knownCards.has(card.id) ? ' • ✓ Знаю' : ''}`;
    if (frontEl) frontEl.innerText = card.front;
    if (backEl) backEl.innerText = card.back;
    if (counterEl) counterEl.innerText = `${state.currentCardIndex + 1} / ${state.flashcards.length}`;
  }

  // --------------------------------------------------------------------------
  // ЭКЗАМЕНАЦИОННЫЙ ТЕСТ (TAB 5)
  // --------------------------------------------------------------------------
  function renderQuiz() {
    const container = document.getElementById('quiz-container');
    if (!container || !window.APP_DATA) return;

    const quiz = window.APP_DATA.quiz;

    if (state.quizIndex >= quiz.length) {
      const pct = Math.round((state.quizScore / quiz.length) * 100);
      if (pct >= 80 && typeof confetti === 'function') {
        confetti({ particleCount: 90, spread: 80, origin: { y: 0.6 } });
      }
      container.innerHTML = `
        <div class="text-center py-6 space-y-4">
          <div class="text-5xl">${pct >= 80 ? '🏆' : (pct >= 60 ? '👍' : '📚')}</div>
          <h3 class="text-2xl font-black text-slate-900 dark:text-white">Результат: ${state.quizScore} из ${quiz.length} (${pct}%)</h3>
          <p class="text-sm text-slate-500 dark:text-slate-400">
            ${pct >= 80 ? 'Отличная готовность к защите Практической работы №6!' : 'Повторите проблемные вопросы в шпаргалке и попробуйте снова.'}
          </p>
          <button id="quiz-restart-btn" class="px-5 py-2.5 rounded-xl bg-indigo-600 text-white font-bold text-sm hover:bg-indigo-700 transition shadow-sm">
            🔄 Пройти тест заново
          </button>
        </div>
      `;
      document.getElementById('quiz-restart-btn')?.addEventListener('click', () => {
        state.quizIndex = 0;
        state.quizScore = 0;
        state.selectedOption = null;
        state.isAnswered = false;
        renderQuiz();
      });
      return;
    }

    const q = quiz[state.quizIndex];

    container.innerHTML = `
      <div class="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400 mb-4">
        <span class="font-bold uppercase tracking-wider text-indigo-600 dark:text-indigo-400">Вопрос ${state.quizIndex + 1} из ${quiz.length}</span>
        <span class="font-mono font-semibold">Баллы: ${state.quizScore}</span>
      </div>
      <div class="w-full bg-slate-100 dark:bg-slate-700 rounded-full h-1.5 mb-5">
        <div class="bg-indigo-600 h-1.5 rounded-full transition-all" style="width: ${Math.round(((state.quizIndex) / quiz.length) * 100)}%"></div>
      </div>

      <h3 class="text-base md:text-lg font-bold text-slate-900 dark:text-white mb-5 leading-snug">${q.question}</h3>

      <div class="space-y-2.5" id="quiz-options">
        ${q.options.map((opt, idx) => {
          let cls = 'w-full text-left p-3.5 rounded-xl border text-xs md:text-sm font-medium transition ';
          if (!state.isAnswered) {
            cls += 'bg-slate-50 dark:bg-slate-900/40 border-slate-200 dark:border-slate-700 hover:border-indigo-400 hover:bg-indigo-50/50 dark:hover:bg-slate-700/60 text-slate-800 dark:text-slate-200';
          } else if (idx === q.correct) {
            cls += 'bg-emerald-50 dark:bg-emerald-950/60 border-emerald-500 text-emerald-900 dark:text-emerald-200 font-bold';
          } else if (idx === state.selectedOption) {
            cls += 'bg-rose-50 dark:bg-rose-950/60 border-rose-500 text-rose-900 dark:text-rose-200';
          } else {
            cls += 'bg-slate-50 dark:bg-slate-900/30 border-slate-200 dark:border-slate-700 text-slate-400 opacity-70';
          }
          return `<button data-opt-idx="${idx}" ${state.isAnswered ? 'disabled' : ''} class="${cls}">${opt}</button>`;
        }).join('')}
      </div>

      ${state.isAnswered ? `
        <div class="mt-5 p-4 rounded-xl text-xs md:text-sm leading-relaxed ${
          state.selectedOption === q.correct
            ? 'bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 text-emerald-900 dark:text-emerald-200'
            : 'bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 text-amber-900 dark:text-amber-200'
        }">
          <div class="font-bold mb-1">${state.selectedOption === q.correct ? '✅ Верно!' : '❌ Неверно.'}</div>
          <div>${q.explanation}</div>
        </div>
        <div class="mt-5 flex justify-end">
          <button id="quiz-next-btn" class="px-5 py-2.5 rounded-xl bg-indigo-600 text-white font-bold text-xs md:text-sm hover:bg-indigo-700 transition shadow-sm">
            ${state.quizIndex + 1 === quiz.length ? 'Показать результат →' : 'Следующий вопрос →'}
          </button>
        </div>
      ` : ''}
    `;

    container.querySelectorAll('[data-opt-idx]').forEach(btn => {
      btn.addEventListener('click', (e) => {
        if (state.isAnswered) return;
        const idx = parseInt(e.currentTarget.dataset.optIdx, 10);
        state.selectedOption = idx;
        state.isAnswered = true;
        if (idx === q.correct) state.quizScore++;
        renderQuiz();
      });
    });

    document.getElementById('quiz-next-btn')?.addEventListener('click', () => {
      state.quizIndex++;
      state.selectedOption = null;
      state.isAnswered = false;
      renderQuiz();
    });
  }

  // --------------------------------------------------------------------------
  // ИНИЦИАЛИЗАЦИЯ
  // --------------------------------------------------------------------------
  document.addEventListener('DOMContentLoaded', () => {
    initTheme();
    initTabs();
    initAnswerMode();
    initCategoryFilter();
    initSearch();
    initTheorySearch();
    initDistributionSim();
    initFlashcards();

    renderQuestions();
    renderTheory();
    renderDistributionSim();
    renderEpcRules();
    renderFlashcard();
    renderQuiz();
  });
})();
