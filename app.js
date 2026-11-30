// ============================================================================
// APP.JS — Интерактивная платформа подготовки к защите ПР №5 (BPMN 2.0)
// ============================================================================

(function () {
  'use strict';

  // --------------------------------------------------------------------------
  // ГЛОБАЛЬНОЕ СОСТОЯНИЕ (STATE)
  // --------------------------------------------------------------------------
  const state = {
    activeTab: 'cheatsheet',
    answerMode: localStorage.getItem('sa_bpmn_mode') || 'user', // 'user', 'improved', 'chicken'
    searchQuery: '',
    learnedQuestions: new Set(JSON.parse(localStorage.getItem('sa_bpmn_learned') || '[]')),
    
    // Флэш-карты
    flashcards: [...(window.APP_DATA ? window.APP_DATA.flashcards : [])],
    currentCardIndex: 0,
    isCardFlipped: false,
    knownCards: new Set(JSON.parse(localStorage.getItem('sa_bpmn_known_cards') || '[]')),

    // Тестирование
    quizIndex: 0,
    quizScore: 0,
    selectedOption: null,
    isAnswered: false,

    // Симулятор шлюзов
    simGateway: 'xor', // 'xor', 'and', 'or', 'event'
    simXorChoice: 'cond1', // 'cond1', 'cond2', 'default'
    simOrBranches: { a: true, b: false, c: true },
    simEventTriggered: null, // 'msg' or 'timer'
    isSimRunning: false
  };

  // --------------------------------------------------------------------------
  // ВСПОМОГАТЕЛЬНЫЕ ФУНКЦИИ (HELPERS)
  // --------------------------------------------------------------------------

  // Простой и безопасный Markdown-парсер в HTML
  function parseMarkdown(mdText) {
    if (!mdText) return '';
    let html = mdText
      // Заголовки
      .replace(/^### (.*$)/gim, '<h4 class="text-sm font-bold text-slate-800 dark:text-slate-200 mt-3 mb-1.5">$1</h4>')
      .replace(/^## (.*$)/gim, '<h3 class="text-base font-bold text-slate-900 dark:text-white mt-4 mb-2">$1</h3>')
      // Жирный и курсив
      .replace(/\*\*(.*?)\*\*/gim, '<strong class="font-bold text-slate-900 dark:text-white">$1</strong>')
      .replace(/\*(.*?)\*/gim, '<em class="italic">$1</em>')
      // Инлайн-код
      .replace(/`([^`]+)`/gim, '<code class="px-1.5 py-0.5 rounded text-xs font-mono bg-slate-100 dark:bg-slate-700/80 text-indigo-600 dark:text-indigo-400 font-semibold border border-slate-200 dark:border-slate-600">$1</code>')
      // Цитаты
      .replace(/^>\s+(.*$)/gim, '<div class="my-2 p-2.5 bg-amber-50 dark:bg-amber-950/40 border-l-3 border-amber-500 rounded-r text-xs text-amber-900 dark:text-amber-200">$1</div>');

    // Списки
    const lines = html.split('\n');
    let inUl = false;
    let inOl = false;
    let res = [];

    for (let i = 0; i < lines.length; i++) {
      const line = lines[i].trim();
      if (line.startsWith('* ') || line.startsWith('- ')) {
        if (!inUl) {
          res.push('<ul class="list-disc list-inside space-y-1.5 my-2 text-slate-700 dark:text-slate-300">');
          inUl = true;
        }
        res.push(`<li class="leading-relaxed pl-1">${line.substring(2)}</li>`);
      } else if (/^\d+\.\s/.test(line)) {
        if (!inOl) {
          res.push('<ol class="list-decimal list-inside space-y-1.5 my-2 text-slate-700 dark:text-slate-300">');
          inOl = true;
        }
        res.push(`<li class="leading-relaxed pl-1">${line.replace(/^\d+\.\s/, '')}</li>`);
      } else {
        if (inUl) { res.push('</ul>'); inUl = false; }
        if (inOl) { res.push('</ol>'); inOl = false; }
        if (line.length > 0) {
          res.push(`<p class="leading-relaxed my-1 text-slate-700 dark:text-slate-300">${line}</p>`);
        }
      }
    }
    if (inUl) res.push('</ul>');
    if (inOl) res.push('</ol>');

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
    const tabButtons = document.querySelectorAll('[data-tab-target]');
    tabButtons.forEach(btn => {
      btn.addEventListener('click', () => {
        const target = btn.dataset.tabTarget;
        switchTab(target);
      });
    });
  }

  function switchTab(tabId) {
    state.activeTab = tabId;

    // Скрываем все панели
    document.querySelectorAll('.tab-pane').forEach(pane => {
      pane.classList.add('hidden');
      pane.classList.remove('active');
    });

    // Показываем целевую панель
    const targetPane = document.getElementById(`tab-${tabId}`);
    if (targetPane) {
      targetPane.classList.remove('hidden');
      targetPane.classList.add('active');
    }

    // Обновляем состояние кнопок (десктоп + мобайл)
    document.querySelectorAll('[data-tab-target]').forEach(btn => {
      if (btn.dataset.tabTarget === tabId) {
        btn.classList.add('active', 'border-indigo-600', 'text-indigo-600', 'dark:border-indigo-400', 'dark:text-indigo-400');
        btn.classList.remove('border-transparent', 'text-slate-500', 'hover:text-slate-700', 'dark:text-slate-400');
      } else {
        btn.classList.remove('active', 'border-indigo-600', 'text-indigo-600', 'dark:border-indigo-400', 'dark:text-indigo-400');
        btn.classList.add('border-transparent', 'text-slate-500', 'hover:text-slate-700', 'dark:text-slate-400');
      }
    });

    // При переключении рендерим специфические компоненты
    if (tabId === 'theory') {
      renderTheory();
    } else if (tabId === 'calculators') {
      renderSimGatewayControls();
      renderSimSvg();
      renderBpmnRules();
    } else if (tabId === 'flashcards') {
      renderFlashcard();
    } else if (tabId === 'quiz') {
      renderQuiz();
    }

    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  // --------------------------------------------------------------------------
  // РЕЖИМЫ ОТВЕТОВ (USER vs IMPROVED vs CHICKEN)
  // --------------------------------------------------------------------------
  function initAnswerMode() {
    const btnUser = document.getElementById('btn-mode-user');
    const btnImproved = document.getElementById('btn-mode-improved');
    const btnChicken = document.getElementById('btn-mode-chicken');

    if (btnUser) {
      btnUser.addEventListener('click', () => setAnswerMode('user'));
    }
    if (btnImproved) {
      btnImproved.addEventListener('click', () => setAnswerMode('improved'));
    }
    if (btnChicken) {
      btnChicken.addEventListener('click', () => setAnswerMode('chicken'));
    }

    updateAnswerModeUI();
  }

  function setAnswerMode(mode) {
    state.answerMode = mode;
    localStorage.setItem('sa_bpmn_mode', mode);
    updateAnswerModeUI();
    renderQuestions();
  }

  function updateAnswerModeUI() {
    const btnUser = document.getElementById('btn-mode-user');
    const btnImproved = document.getElementById('btn-mode-improved');
    const btnChicken = document.getElementById('btn-mode-chicken');

    const activeClasses = ['bg-white', 'dark:bg-slate-800', 'text-indigo-600', 'dark:text-indigo-400', 'shadow-sm', 'font-bold', 'border', 'border-indigo-200/50', 'dark:border-indigo-500/30'];
    const activeChickenClasses = ['bg-amber-100', 'dark:bg-amber-900/60', 'text-amber-900', 'dark:text-amber-200', 'shadow-sm', 'font-bold', 'border', 'border-amber-300', 'dark:border-amber-700'];
    const inactiveClasses = ['text-slate-600', 'dark:text-slate-400', 'hover:text-slate-900', 'dark:hover:text-white', 'border', 'border-transparent', 'font-medium'];

    [btnUser, btnImproved, btnChicken].forEach(btn => {
      if (!btn) return;
      btn.classList.remove(...activeClasses, ...activeChickenClasses, ...inactiveClasses);
    });

    if (state.answerMode === 'chicken') {
      if (btnChicken) btnChicken.classList.add(...activeChickenClasses);
      if (btnUser) btnUser.classList.add(...inactiveClasses);
      if (btnImproved) btnImproved.classList.add(...inactiveClasses);
    } else if (state.answerMode === 'improved') {
      if (btnImproved) btnImproved.classList.add(...activeClasses);
      if (btnUser) btnUser.classList.add(...inactiveClasses);
      if (btnChicken) btnChicken.classList.add(...inactiveClasses);
    } else {
      // 'user'
      if (btnUser) btnUser.classList.add(...activeClasses);
      if (btnImproved) btnImproved.classList.add(...inactiveClasses);
      if (btnChicken) btnChicken.classList.add(...inactiveClasses);
    }
  }

  // --------------------------------------------------------------------------
  // ВОПРОСЫ (CHEATSHEET)
  // --------------------------------------------------------------------------
  function renderQuickIndex() {
    const container = document.getElementById('quick-index-pills');
    if (!container || !window.APP_DATA) return;

    container.innerHTML = window.APP_DATA.questions.map(q => {
      const isLearned = state.learnedQuestions.has(q.id);
      return `
        <a href="#question-${q.id}" class="px-2.5 py-1 rounded-md text-xs font-semibold transition flex items-center gap-1.5 ${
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

    const query = state.searchQuery.toLowerCase().trim();
    const mode = state.answerMode;

    const filtered = window.APP_DATA.questions.filter(q => {
      if (!query) return true;
      const targetText = mode === 'chicken' ? q.chickenAnswer : (mode === 'improved' ? q.improvedAnswer : q.userAnswer);
      return (
        q.title.toLowerCase().includes(query) ||
        targetText.toLowerCase().includes(query) ||
        q.userAnswer.toLowerCase().includes(query) ||
        q.improvedAnswer.toLowerCase().includes(query) ||
        (q.oralDefense && q.oralDefense.toLowerCase().includes(query)) ||
        (q.category && q.category.toLowerCase().includes(query))
      );
    });

    if (filtered.length === 0) {
      container.innerHTML = `
        <div class="text-center py-12 bg-white dark:bg-slate-800 rounded-xl border border-slate-200 dark:border-slate-700 text-slate-400">
          <p class="text-base font-semibold">Ничего не найдено по запросу «${state.searchQuery}»</p>
          <button id="reset-search-btn" class="mt-3 px-4 py-2 bg-indigo-600 text-white rounded-lg text-xs font-bold hover:bg-indigo-700 transition">
            Сбросить фильтр поиска
          </button>
        </div>
      `;
      document.getElementById('reset-search-btn')?.addEventListener('click', () => {
        state.searchQuery = '';
        const input = document.getElementById('global-search');
        if (input) input.value = '';
        renderQuestions();
      });
      return;
    }

    container.innerHTML = filtered.map(q => {
      const isLearned = state.learnedQuestions.has(q.id);
      
      let mainAnswerText = q.userAnswer;
      let modeBadge = `<span class="inline-flex items-center gap-1 text-[11px] font-semibold px-2 py-0.5 rounded-full bg-indigo-100 text-indigo-800 dark:bg-indigo-900/60 dark:text-indigo-300">🎯 Твой вариант (из файла)</span>`;

      if (mode === 'improved') {
        mainAnswerText = q.improvedAnswer;
        modeBadge = `<span class="inline-flex items-center gap-1 text-[11px] font-semibold px-2 py-0.5 rounded-full bg-purple-100 text-purple-800 dark:bg-purple-900/60 dark:text-purple-300">⭐ Улучшенные (BPMN Pro)</span>`;
      } else if (mode === 'chicken') {
        mainAnswerText = q.chickenAnswer;
        modeBadge = `<span class="inline-flex items-center gap-1 text-[11px] font-semibold px-2 py-0.5 rounded-full bg-amber-100 text-amber-900 dark:bg-amber-900/60 dark:text-amber-200">🐥 Вариант «Цыплёнок» (Блиц)</span>`;
      }

      const formattedAnswer = parseMarkdown(mainAnswerText);

      return `
        <article class="bg-white dark:bg-slate-800 rounded-xl border ${isLearned ? 'border-emerald-400 dark:border-emerald-600 bg-emerald-50/15' : 'border-slate-200 dark:border-slate-700'} shadow-sm hover:shadow-md transition-all duration-200 p-5 md:p-6" id="question-${q.id}">
          
          <!-- Header -->
          <header class="flex flex-wrap items-start justify-between gap-3 border-b border-slate-100 dark:border-slate-700/60 pb-4 mb-4">
            <div class="flex items-center gap-3">
              <span class="inline-flex items-center justify-center w-9 h-9 rounded-lg font-bold text-sm ${isLearned ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-900/50 dark:text-emerald-300' : 'bg-indigo-100 text-indigo-700 dark:bg-indigo-900/50 dark:text-indigo-300'}">
                ${q.id}
              </span>
              <div>
                <h3 class="text-base md:text-lg font-bold text-slate-900 dark:text-white leading-snug">${q.title}</h3>
                <span class="inline-block mt-0.5 text-xs font-semibold px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-700 text-slate-600 dark:text-slate-300">${q.category}</span>
              </div>
            </div>

            <!-- Action buttons -->
            <div class="flex items-center gap-2">
              <button data-speech-id="${q.id}" class="speech-btn no-print flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg bg-slate-100 dark:bg-slate-700 hover:bg-slate-200 dark:hover:bg-slate-600 text-slate-700 dark:text-slate-200 transition" title="Озвучить ответ">
                <svg class="w-3.5 h-3.5 text-indigo-500" fill="currentColor" viewBox="0 0 24 24"><path d="M3 9v6h4l5 5V4L7 9H3zm13.5 3c0-1.77-1.02-3.29-2.5-4.03v8.05c1.48-.73 2.5-2.25 2.5-4.02z"/></svg>
                <span>Озвучить</span>
              </button>
              <button data-learn-id="${q.id}" class="learn-btn no-print flex items-center gap-1 px-3 py-1.5 text-xs font-semibold rounded-lg ${isLearned ? 'bg-emerald-600 text-white shadow-xs' : 'bg-slate-100 dark:bg-slate-700 text-slate-600 dark:text-slate-300 hover:bg-emerald-50 hover:text-emerald-600'} transition">
                ${isLearned ? '✓ Выучено' : 'Отметить выученным'}
              </button>
            </div>
          </header>

          <!-- Answer Body -->
          <div class="mb-4 p-4 ${mode === 'chicken' ? 'bg-amber-50/70 dark:bg-amber-950/30 border-l-4 border-amber-500' : (mode === 'improved' ? 'bg-purple-50/70 dark:bg-purple-950/30 border-l-4 border-purple-500' : 'bg-indigo-50/70 dark:bg-indigo-950/30 border-l-4 border-indigo-500')} rounded-r-xl">
            <div class="flex items-center justify-between text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-300 mb-2">
              <span class="flex items-center gap-1.5">
                <span>📖</span>
                <span>Формулировка ответа к вопросу:</span>
              </span>
              ${modeBadge}
            </div>
            <div class="text-sm md:text-[15px] space-y-2">
              ${formattedAnswer}
            </div>
          </div>

          <!-- Oral defense speech box -->
          <div class="mb-3 p-3.5 bg-emerald-50/80 dark:bg-emerald-950/30 border-l-4 border-emerald-500 rounded-r-lg">
            <div class="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-emerald-800 dark:text-emerald-300 mb-1">
              <span>🗣️</span>
              <span>Как уверенно сказать на защите (15 секунд):</span>
            </div>
            <p class="text-xs md:text-sm text-slate-700 dark:text-slate-300 italic leading-relaxed">
              «${q.oralDefense}»
            </p>
          </div>

          <!-- Exam trap tip box -->
          <div class="p-3.5 bg-amber-50/80 dark:bg-amber-950/30 border-l-4 border-amber-400 rounded-r-lg">
            <div class="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-amber-800 dark:text-amber-300 mb-1">
              <span>💡</span>
              <span>Ловушка преподавателя на защите:</span>
            </div>
            <p class="text-xs md:text-sm text-slate-700 dark:text-slate-300 leading-relaxed">
              ${q.examTip}
            </p>
          </div>
        </article>
      `;
    }).join('');

    // Навешиваем слушатели на кнопки "Выучено" и "Озвучить"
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
    renderQuickIndex();
  }

  function toggleLearned(questionId) {
    if (state.learnedQuestions.has(questionId)) {
      state.learnedQuestions.delete(questionId);
    } else {
      state.learnedQuestions.add(questionId);
      // Конфетти при изучении
      if (typeof confetti === 'function') {
        confetti({
          particleCount: 40,
          spread: 60,
          origin: { y: 0.8 }
        });
      }
    }
    localStorage.setItem('sa_bpmn_learned', JSON.stringify(Array.from(state.learnedQuestions)));
    renderQuestions();
  }

  function updateProgressHeader() {
    const total = window.APP_DATA ? window.APP_DATA.questions.length : 11;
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
    } else if (state.answerMode === 'improved') {
      textToSpeak += q.improvedAnswer;
    } else {
      textToSpeak += q.userAnswer;
    }
    // Очищаем markdown символы для приятного звучания
    textToSpeak = textToSpeak.replace(/[\*\#\`\>]/g, '').replace(/\n+/g, '. ');

    currentUtterance = new SpeechSynthesisUtterance(textToSpeak);
    currentUtterance.lang = 'ru-RU';
    currentUtterance.rate = 1.05;

    currentUtterance.onstart = () => updateSpeechButtons(questionId, true);
    currentUtterance.onend = () => updateSpeechButtons(null);
    currentUtterance.onerror = () => updateSpeechButtons(null);

    window.speechSynthesis.speak(currentUtterance);
  }

  function updateSpeechButtons(activeId, isPlaying = false) {
    document.querySelectorAll('.speech-btn').forEach(btn => {
      const qId = parseInt(btn.dataset.speechId, 10);
      const span = btn.querySelector('span');
      if (isPlaying && qId === activeId) {
        btn.classList.add('bg-indigo-600', 'text-white');
        btn.classList.remove('bg-slate-100', 'text-slate-700');
        if (span) span.innerText = 'Остановить';
      } else {
        btn.classList.remove('bg-indigo-600', 'text-white');
        btn.classList.add('bg-slate-100', 'text-slate-700');
        if (span) span.innerText = 'Озвучить';
      }
    });
  }

  // --------------------------------------------------------------------------
  // ТЕОРИЯ (THEORY HANDBOOK)
  // --------------------------------------------------------------------------
  function renderTheory() {
    const container = document.getElementById('theory-container');
    if (!container || !window.APP_DATA) return;

    const searchInput = document.getElementById('theory-search');
    const query = searchInput ? searchInput.value.toLowerCase().trim() : '';

    const sections = window.APP_DATA.theorySections.filter(sec => {
      if (!query) return true;
      return sec.title.toLowerCase().includes(query) ||
             sec.summary.toLowerCase().includes(query) ||
             sec.content.toLowerCase().includes(query);
    });

    if (sections.length === 0) {
      container.innerHTML = `
        <div class="text-center py-10 text-slate-400 bg-white dark:bg-slate-800 rounded-xl border border-slate-200 dark:border-slate-700">
          <p>Ничего не найдено в справочнике по запросу «${query}»</p>
        </div>
      `;
      return;
    }

    container.innerHTML = sections.map((sec, idx) => {
      const formattedContent = parseMarkdown(sec.content);
      return `
        <div class="bg-white dark:bg-slate-800 rounded-xl border border-slate-200 dark:border-slate-700 shadow-sm overflow-hidden" id="${sec.id}">
          <button class="theory-toggle w-full px-5 py-4 text-left flex items-center justify-between gap-3 bg-slate-50/50 dark:bg-slate-800/80 hover:bg-slate-100/60 dark:hover:bg-slate-700/60 transition border-b border-slate-100 dark:border-slate-700">
            <div>
              <h3 class="text-base font-bold text-slate-900 dark:text-white">${sec.title}</h3>
              <p class="text-xs text-slate-500 dark:text-slate-400 mt-0.5">${sec.summary}</p>
            </div>
            <svg class="theory-arrow w-5 h-5 text-slate-400 transform transition-transform duration-200 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M19 9l-7 7-7-7"/></svg>
          </button>
          <div class="theory-content p-5 md:p-6 text-sm md:text-[15px] space-y-3 leading-relaxed border-t border-slate-100 dark:border-slate-700/60">
            ${formattedContent}
          </div>
        </div>
      `;
    }).join('');

    // Слушатели аккордеона
    container.querySelectorAll('.theory-toggle').forEach(btn => {
      btn.addEventListener('click', () => {
        const content = btn.nextElementSibling;
        const arrow = btn.querySelector('.theory-arrow');
        content.classList.toggle('hidden');
        if (content.classList.contains('hidden')) {
          arrow.classList.remove('rotate-180');
        } else {
          arrow.classList.add('rotate-180');
        }
      });
    });
  }

  // --------------------------------------------------------------------------
  // СИМУЛЯТОР ШЛЮЗОВ BPMN 2.0 (GATEWAY TOKEN SIMULATOR)
  // --------------------------------------------------------------------------
  function initGatewaySimulator() {
    const toggleContainer = document.getElementById('sim-gateway-toggle');
    if (!toggleContainer) return;

    toggleContainer.querySelectorAll('.sim-gw-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        state.simGateway = btn.dataset.gw;
        
        // Обновляем вид кнопок
        toggleContainer.querySelectorAll('.sim-gw-btn').forEach(b => {
          b.classList.remove('bg-white', 'dark:bg-slate-800', 'text-indigo-600', 'dark:text-indigo-400', 'font-bold', 'shadow-xs');
          b.classList.add('text-slate-600', 'dark:text-slate-300', 'font-medium');
        });
        btn.classList.add('bg-white', 'dark:bg-slate-800', 'text-indigo-600', 'dark:text-indigo-400', 'font-bold', 'shadow-xs');
        btn.classList.remove('text-slate-600', 'dark:text-slate-300', 'font-medium');

        renderSimGatewayControls();
        renderSimSvg();
      });
    });

    renderSimGatewayControls();
    renderSimSvg();
  }

  function renderSimGatewayControls() {
    const container = document.getElementById('sim-controls-container');
    if (!container) return;

    const gw = state.simGateway;

    if (gw === 'xor') {
      container.innerHTML = `
        <div class="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <span class="text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-300 block mb-1">
              Условия исходящих потоков для XOR-split:
            </span>
            <div class="flex flex-wrap gap-3 text-xs">
              <label class="flex items-center gap-1.5 cursor-pointer">
                <input type="radio" name="xor-choice" value="cond1" ${state.simXorChoice === 'cond1' ? 'checked' : ''} class="text-indigo-600 focus:ring-indigo-500">
                <span>Ветка 1: Сумма > 100k ₽ [VIP]</span>
              </label>
              <label class="flex items-center gap-1.5 cursor-pointer">
                <input type="radio" name="xor-choice" value="cond2" ${state.simXorChoice === 'cond2' ? 'checked' : ''} class="text-indigo-600 focus:ring-indigo-500">
                <span>Ветка 2: Сумма > 10k ₽ [Стандарт]</span>
              </label>
              <label class="flex items-center gap-1.5 cursor-pointer">
                <input type="radio" name="xor-choice" value="default" ${state.simXorChoice === 'default' ? 'checked' : ''} class="text-indigo-600 focus:ring-indigo-500">
                <span>Ветка 3: По умолчанию (Default /)</span>
              </label>
            </div>
          </div>
          <button id="sim-run-btn" class="px-5 py-2.5 rounded-lg bg-indigo-600 text-white font-bold text-xs hover:bg-indigo-700 transition shadow-sm flex items-center justify-center gap-2 shrink-0">
            <span>🚀</span>
            <span>Запустить токен</span>
          </button>
        </div>
      `;

      container.querySelectorAll('input[name="xor-choice"]').forEach(radio => {
        radio.addEventListener('change', (e) => {
          state.simXorChoice = e.target.value;
          renderSimSvg();
        });
      });
    } else if (gw === 'and') {
      container.innerHTML = `
        <div class="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <span class="text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-300 block mb-1">
              Параллельное безусловное ветвление (AND):
            </span>
            <p class="text-xs text-slate-500 dark:text-slate-400">
              Шлюз AND не проверяет условия: он одновременно создает 3 параллельных токена по всем веткам!
            </p>
          </div>
          <button id="sim-run-btn" class="px-5 py-2.5 rounded-lg bg-indigo-600 text-white font-bold text-xs hover:bg-indigo-700 transition shadow-sm flex items-center justify-center gap-2 shrink-0">
            <span>🚀</span>
            <span>Запустить параллельные токены</span>
          </button>
        </div>
      `;
    } else if (gw === 'or') {
      container.innerHTML = `
        <div class="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <span class="text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-300 block mb-1">
              Включающий шлюз (OR): выберите сработавшие условия
            </span>
            <div class="flex flex-wrap gap-4 text-xs">
              <label class="flex items-center gap-1.5 cursor-pointer">
                <input type="checkbox" id="or-chk-a" ${state.simOrBranches.a ? 'checked' : ''} class="rounded text-indigo-600">
                <span>Ветка A: Отправить SMS</span>
              </label>
              <label class="flex items-center gap-1.5 cursor-pointer">
                <input type="checkbox" id="or-chk-b" ${state.simOrBranches.b ? 'checked' : ''} class="rounded text-indigo-600">
                <span>Ветка B: Отправить Email</span>
              </label>
              <label class="flex items-center gap-1.5 cursor-pointer">
                <input type="checkbox" id="or-chk-c" ${state.simOrBranches.c ? 'checked' : ''} class="rounded text-indigo-600">
                <span>Ветка C: Уведомить Telegram</span>
              </label>
            </div>
          </div>
          <button id="sim-run-btn" class="px-5 py-2.5 rounded-lg bg-indigo-600 text-white font-bold text-xs hover:bg-indigo-700 transition shadow-sm flex items-center justify-center gap-2 shrink-0">
            <span>🚀</span>
            <span>Запустить токены</span>
          </button>
        </div>
      `;

      ['a', 'b', 'c'].forEach(branchKey => {
        const chk = document.getElementById(`or-chk-${branchKey}`);
        if (chk) {
          chk.addEventListener('change', (e) => {
            state.simOrBranches[branchKey] = e.target.checked;
            renderSimSvg();
          });
        }
      });
    } else if (gw === 'event') {
      container.innerHTML = `
        <div class="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <span class="text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-300 block mb-1">
              Событийный шлюз (Event-based): кликните событие, наступившее первым
            </span>
            <div class="flex flex-wrap gap-3">
              <button id="ev-btn-msg" class="px-3.5 py-1.5 rounded-lg bg-sky-600 text-white text-xs font-bold hover:bg-sky-700 transition flex items-center gap-1.5">
                <span>✉️</span>
                <span>Событие 1: Клиент прислал ответ!</span>
              </button>
              <button id="ev-btn-timer" class="px-3.5 py-1.5 rounded-lg bg-amber-600 text-white text-xs font-bold hover:bg-amber-700 transition flex items-center gap-1.5">
                <span>⏱️</span>
                <span>Событие 2: Истек таймер 3 дня!</span>
              </button>
            </div>
          </div>
          <button id="sim-reset-ev-btn" class="px-4 py-2 rounded-lg bg-slate-200 dark:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs font-semibold hover:bg-slate-300 transition">
            Сброс ожидания
          </button>
        </div>
      `;

      document.getElementById('ev-btn-msg')?.addEventListener('click', () => {
        state.simEventTriggered = 'msg';
        renderSimSvg();
      });
      document.getElementById('ev-btn-timer')?.addEventListener('click', () => {
        state.simEventTriggered = 'timer';
        renderSimSvg();
      });
      document.getElementById('sim-reset-ev-btn')?.addEventListener('click', () => {
        state.simEventTriggered = null;
        renderSimSvg();
      });
    }

    const runBtn = document.getElementById('sim-run-btn');
    if (runBtn) {
      runBtn.addEventListener('click', () => animateSimToken());
    }
  }

  function renderSimSvg() {
    const svg = document.getElementById('sim-svg-canvas');
    const explBox = document.getElementById('sim-explanation-box');
    const statusPill = document.getElementById('sim-status-pill');
    if (!svg) return;

    const gw = state.simGateway;

    // Символ шлюза
    let gwSymbol = 'X';
    if (gw === 'and') gwSymbol = '+';
    if (gw === 'or') gwSymbol = '○';
    if (gw === 'event') gwSymbol = '⬟';

    let branch1Active = false;
    let branch2Active = false;
    let branch3Active = false;
    let explText = '';

    if (gw === 'xor') {
      branch1Active = state.simXorChoice === 'cond1';
      branch2Active = state.simXorChoice === 'cond2';
      branch3Active = state.simXorChoice === 'default';
      explText = `<strong>Шлюз XOR (Исключающий «ИЛИ»):</strong> Из всех исходящих маршрутов активируется <em>строго один</em> — первый, для которого условие истинно. На выходе токен идет по выбранной ветке. На слиянии <strong>XOR-join</strong> токен сразу выходит дальше без ожидания.`;
      if (statusPill) statusPill.innerText = `XOR: Активен путь [${state.simXorChoice}]`;
    } else if (gw === 'and') {
      branch1Active = true;
      branch2Active = true;
      branch3Active = true;
      explText = `<strong>Шлюз AND (Параллельный):</strong> На ветвлении шлюз <em>одновременно</em> создает токены во всех трех ветках. На слиянии <strong>AND-join</strong> процесс ожидает прихода токенов <em>со всех трех маршрутов</em>, и только после сборки всех частей один токен выходит дальше.`;
      if (statusPill) statusPill.innerText = `AND: Все 3 ветки активны параллельно`;
    } else if (gw === 'or') {
      branch1Active = state.simOrBranches.a;
      branch2Active = state.simOrBranches.b;
      branch3Active = state.simOrBranches.c;
      const count = [branch1Active, branch2Active, branch3Active].filter(Boolean).length;
      explText = `<strong>Шлюз OR (Включающий):</strong> Активирует любую комбинацию путей от 1 до всех (сейчас активно: <strong>${count} из 3</strong>). На слиянии <strong>OR-join</strong> работает «умная синхронизация»: шлюз ждет только те ветки, которые были реально запущены, не блокируя процесс из-за неактивных!`;
      if (statusPill) statusPill.innerText = `OR: Активно ${count} из 3 веток`;
    } else if (gw === 'event') {
      branch1Active = state.simEventTriggered === 'msg';
      branch2Active = state.simEventTriggered === 'timer';
      branch3Active = false;
      if (!state.simEventTriggered) {
        explText = `<strong>Событийный шлюз (Event-based):</strong> Процесс замирает и ожидает наступления одного из внешних событий. Нажмите кнопку «Пришло сообщение» или «Истек таймер», чтобы увидеть выбор ветки!`;
        if (statusPill) statusPill.innerText = `Ожидание внешнего события...`;
      } else if (state.simEventTriggered === 'msg') {
        explText = `<strong>Победило событие «Сообщение»:</strong> Письмо от клиента пришло первым! Верхняя ветка активировалась, а ветка ожидания таймера мгновенно аннулирована (токен сгорел). Слияние выполняется шлюзом XOR-join.`;
        if (statusPill) statusPill.innerText = `Событие «Сообщение» перехватило токен!`;
      } else {
        explText = `<strong>Победило событие «Таймер (3 дня)»:</strong> Клиент не ответил вовремя. Тайм-аут сработал первым, токен пошел по ветке эскалации, а ветка ожидания сообщения аннулирована.`;
        if (statusPill) statusPill.innerText = `Тайм-аут 3 дня сработал первым!`;
      }
    }

    if (explBox) explBox.innerHTML = explText;

    // Формируем SVG графику
    const c1 = branch1Active ? '#10b981' : '#475569';
    const c2 = branch2Active ? '#10b981' : '#475569';
    const c3 = branch3Active ? '#10b981' : '#475569';

    svg.innerHTML = `
      <defs>
        <marker id="arrow" viewBox="0 0 10 10" refX="6" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
          <path d="M 0 1 L 8 5 L 0 9 z" fill="#94a3b8" />
        </marker>
        <marker id="arrow-green" viewBox="0 0 10 10" refX="6" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
          <path d="M 0 1 L 8 5 L 0 9 z" fill="#10b981" />
        </marker>
      </defs>

      <!-- Входящий поток -->
      <circle cx="40" cy="110" r="16" fill="#10b981" fill-opacity="0.2" stroke="#10b981" stroke-width="2" />
      <text x="40" y="114" fill="#10b981" font-size="10" font-weight="bold" text-anchor="middle">Start</text>
      
      <line x1="56" y1="110" x2="130" y2="110" stroke="#94a3b8" stroke-width="2" marker-end="url(#arrow)" />
      
      <!-- Шлюз Split -->
      <g transform="translate(140, 90)">
        <polygon points="20,0 40,20 20,40 0,20" fill="#1e293b" stroke="#6366f1" stroke-width="2.5" />
        <text x="20" y="26" fill="#e0e7ff" font-size="18" font-weight="bold" text-anchor="middle">${gwSymbol}</text>
      </g>
      <text x="160" y="80" fill="#94a3b8" font-size="11" text-anchor="middle" font-weight="bold">${gw.toUpperCase()} Split</text>

      <!-- Ветка 1 (Верхняя) -->
      <path d="M 180 100 Q 210 50, 240 50 L 400 50" fill="none" stroke="${c1}" stroke-width="${branch1Active ? 3 : 1.5}" stroke-dasharray="${branch1Active ? 'none' : '4,4'}" marker-end="url(${branch1Active ? '#arrow-green' : '#arrow'})" />
      <rect x="260" y="32" width="110" height="34" rx="6" fill="#1e293b" stroke="${c1}" stroke-width="${branch1Active ? 2 : 1}" />
      <text x="315" y="53" fill="${branch1Active ? '#a7f3d0' : '#64748b'}" font-size="11" font-weight="bold" text-anchor="middle">Ветка 1: VIP / A</text>

      <!-- Ветка 2 (Средняя) -->
      <path d="M 180 110 L 400 110" fill="none" stroke="${c2}" stroke-width="${branch2Active ? 3 : 1.5}" stroke-dasharray="${branch2Active ? 'none' : '4,4'}" marker-end="url(${branch2Active ? '#arrow-green' : '#arrow'})" />
      <rect x="260" y="93" width="110" height="34" rx="6" fill="#1e293b" stroke="${c2}" stroke-width="${branch2Active ? 2 : 1}" />
      <text x="315" y="114" fill="${branch2Active ? '#a7f3d0' : '#64748b'}" font-size="11" font-weight="bold" text-anchor="middle">Ветка 2: Стандарт</text>

      <!-- Ветка 3 (Нижняя) -->
      <path d="M 180 120 Q 210 170, 240 170 L 400 170" fill="none" stroke="${c3}" stroke-width="${branch3Active ? 3 : 1.5}" stroke-dasharray="${branch3Active ? 'none' : '4,4'}" marker-end="url(${branch3Active ? '#arrow-green' : '#arrow'})" />
      <rect x="260" y="153" width="110" height="34" rx="6" fill="#1e293b" stroke="${c3}" stroke-width="${branch3Active ? 2 : 1}" />
      <text x="315" y="174" fill="${branch3Active ? '#a7f3d0' : '#64748b'}" font-size="11" font-weight="bold" text-anchor="middle">Ветка 3: Default</text>

      <!-- Слияние в Шлюз Join -->
      <path d="M 370 50 Q 420 50, 450 100" fill="none" stroke="${c1}" stroke-width="${branch1Active ? 2.5 : 1}" marker-end="url(#arrow)" />
      <path d="M 370 110 L 450 110" fill="none" stroke="${c2}" stroke-width="${branch2Active ? 2.5 : 1}" marker-end="url(#arrow)" />
      <path d="M 370 170 Q 420 170, 450 120" fill="none" stroke="${c3}" stroke-width="${branch3Active ? 2.5 : 1}" marker-end="url(#arrow)" />

      <!-- Шлюз Join -->
      <g transform="translate(460, 90)">
        <polygon points="20,0 40,20 20,40 0,20" fill="#1e293b" stroke="#6366f1" stroke-width="2.5" />
        <text x="20" y="26" fill="#e0e7ff" font-size="18" font-weight="bold" text-anchor="middle">${gwSymbol}</text>
      </g>
      <text x="480" y="80" fill="#94a3b8" font-size="11" text-anchor="middle" font-weight="bold">${gw.toUpperCase()} Join</text>

      <!-- Выходной поток -->
      <line x1="500" y1="110" x2="570" y2="110" stroke="#94a3b8" stroke-width="2" marker-end="url(#arrow)" />
      
      <!-- Финиш -->
      <circle cx="600" cy="110" r="16" fill="#ef4444" fill-opacity="0.2" stroke="#ef4444" stroke-width="4" />
      <text x="600" y="114" fill="#fca5a5" font-size="10" font-weight="bold" text-anchor="middle">End</text>
    `;
  }

  function animateSimToken() {
    if (state.isSimRunning) return;
    state.isSimRunning = true;

    const svg = document.getElementById('sim-svg-canvas');
    if (!svg) return;

    // Создаем анимированный светящийся токен
    const token = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
    token.setAttribute('r', '7');
    token.setAttribute('fill', '#38bdf8');
    token.setAttribute('stroke', '#ffffff');
    token.setAttribute('stroke-width', '2');
    token.setAttribute('filter', 'drop-shadow(0 0 6px #38bdf8)');
    svg.appendChild(token);

    let progress = 0;
    const interval = setInterval(() => {
      progress += 0.04;
      if (progress >= 1) {
        clearInterval(interval);
        if (token.parentNode) token.parentNode.removeChild(token);
        state.isSimRunning = false;
        return;
      }

      // Траектория
      let x = 40 + progress * 560;
      let y = 110;

      // Если в средней фазе, смещаем по Y в зависимости от активной ветки
      if (progress > 0.28 && progress < 0.75) {
        if (state.simGateway === 'xor') {
          if (state.simXorChoice === 'cond1') y = 50;
          else if (state.simXorChoice === 'default') y = 170;
        } else if (state.simGateway === 'event') {
          if (state.simEventTriggered === 'msg') y = 50;
          else if (state.simEventTriggered === 'timer') y = 110;
        }
      }

      token.setAttribute('cx', x);
      token.setAttribute('cy', y);
    }, 25);
  }

  // --------------------------------------------------------------------------
  // ИНСПЕКТОР ПРАВИЛ И ЛОВУШЕК BPMN (BPMN RULE CHECKER)
  // --------------------------------------------------------------------------
  const BPMN_RULES_DATA = [
    {
      title: 'Поток управления (Sequence Flow) между пулами?',
      status: 'ЗАПРЕЩЕНО СТАНДАРТОМ',
      isAllowed: false,
      ruleText: 'Сплошная стрелка Sequence Flow действует строго ВНУТРИ одного пула. Пересекать границы пулов разрешено ТОЛЬКО пунктирным Потокам сообщений (Message Flow).',
      examDefense: 'Если препод видит сплошную стрелку между пулами — это сразу пересдача. Скажите: «Между пулами только Message Flow».'
    },
    {
      title: 'Таймер как инициирующее (Throwing) событие?',
      status: 'ЗАПРЕЩЕНО СТАНДАРТОМ',
      isAllowed: false,
      ruleText: 'Таймер и Условие в BPMN 2.0 бывают ТОЛЬКО перехватывающими (Catching). Наступление времени или факта нельзя «сгенерировать» в поток, его можно только ожидать.',
      examDefense: 'Таймер всегда с белым циферблатом (пассивное ожидание задержки или расписания).'
    },
    {
      title: 'Разница между User Task и Manual Task',
      status: 'ВАЖНОЕ РАЗЛИЧИЕ',
      isAllowed: true,
      ruleText: 'User Task выполняется человеком через систему BPMS (кнопка в окне программы). Manual Task выполняется человеком физически в реальном мире без компьютера (курьер, грузчик).',
      examDefense: 'Если действие не автоматизировано и выполняется руками в реальности — это Manual Task.'
    },
    {
      title: 'Что делает Terminate End в отличие от обычного End?',
      status: 'КРИТИЧЕСКИЙ НЮАНС',
      isAllowed: true,
      ruleText: 'Обычный None End завершает только свою ветку (остальные параллельные ветки продолжают идти). Terminate End мгновенно уничтожает весь экземпляр процесса и обрывает все ветки!',
      examDefense: 'Любимый вопрос преподавателя. Terminate — это принудительный «kill -9» для всего процесса.'
    },
    {
      title: 'Стартовые события в Ad-Hoc подпроцессе (~)?',
      status: 'ЗАПРЕЩЕНО СТАНДАРТОМ',
      isAllowed: false,
      ruleText: 'В спонтанном подпроцессе (Ad-Hoc, знак тильды) активности выполняются в свободном порядке по усмотрению человека. Начальные и конечные события там запрещены стандартом.',
      examDefense: 'В Ad-Hoc нет предопределенного потока стрелок, поэтому точек входа и выхода нет.'
    },
    {
      title: 'Что происходит с Data Object после финиша процесса?',
      status: 'ОБЪЕКТ ИСЧЕЗАЕТ',
      isAllowed: true,
      ruleText: 'Объект данных (лист с загнутым уголком) — это локальная переменная экземпляра процесса. При завершении процесса он удаляется из памяти. Не путать с Хранилищем данных (БД)!',
      examDefense: 'Хранилище данных (бочонок) сохраняется навсегда в БД, а Объект данных живет только во время прогона процесса.'
    },
    {
      title: 'Как связываются данные и задачи в диаграмме?',
      status: 'ТОЛЬКО АССОЦИАЦИЯМИ',
      isAllowed: true,
      ruleText: 'Данные соединяются с задачами Ассоциациями (пунктирные стрелки направления данных). Сплошные Sequence Flow к данным вести категорически запрещено!',
      examDefense: 'Стрелка ассоциации показывает: данные подаются на вход задачи или являются результатом ее выхода.'
    },
    {
      title: 'В чем разница между XOR-join и OR-join?',
      status: 'РАЗНАЯ СИНХРОНИЗАЦИЯ',
      isAllowed: true,
      ruleText: 'XOR-join пропускает токен сразу же от первой пришедшей ветки без ожидания. OR-join ждет завершения ровно всех реально запущенных на сплите веток, синхронизируя их.',
      examDefense: 'OR-join умный — он не ждет неактивные ветки, но обязательно дождется все активные.'
    }
  ];

  function renderBpmnRules() {
    const container = document.getElementById('bpmn-rules-matrix');
    if (!container) return;

    container.innerHTML = BPMN_RULES_DATA.map((rule, idx) => {
      const isBad = !rule.isAllowed;
      return `
        <div class="p-4 rounded-xl border ${isBad ? 'border-rose-200 dark:border-rose-900/60 bg-rose-50/30 dark:bg-rose-950/20' : 'border-indigo-100 dark:border-indigo-900/40 bg-indigo-50/30 dark:bg-slate-800'} transition hover:shadow-sm">
          <div class="flex items-center justify-between gap-2 mb-2">
            <h4 class="text-xs sm:text-sm font-bold text-slate-900 dark:text-white leading-snug">
              ${rule.title}
            </h4>
            <span class="px-2 py-0.5 rounded text-[10px] font-black shrink-0 ${isBad ? 'bg-rose-100 text-rose-800 dark:bg-rose-900 dark:text-rose-200' : 'bg-emerald-100 text-emerald-800 dark:bg-emerald-900 dark:text-emerald-200'}">
              ${rule.status}
            </span>
          </div>
          <p class="text-xs text-slate-700 dark:text-slate-300 leading-relaxed mb-2.5">
            ${rule.ruleText}
          </p>
          <div class="text-[11px] p-2 rounded-lg bg-white dark:bg-slate-900/80 border border-slate-200/80 dark:border-slate-700 text-slate-600 dark:text-slate-400">
            <strong class="text-indigo-600 dark:text-indigo-400 font-bold">Как сказать на защите:</strong> ${rule.examDefense}
          </div>
        </div>
      `;
    }).join('');
  }

  // --------------------------------------------------------------------------
  // ФЛЭШ-КАРТОЧКИ (FLASHCARDS)
  // --------------------------------------------------------------------------
  function initFlashcards() {
    const cardEl = document.getElementById('flashcard');
    const prevBtn = document.getElementById('fc-prev');
    const nextBtn = document.getElementById('fc-next');
    const knowBtn = document.getElementById('fc-know');
    const dontKnowBtn = document.getElementById('fc-dont-know');

    if (cardEl) {
      cardEl.addEventListener('click', flipCard);
    }
    if (prevBtn) {
      prevBtn.addEventListener('click', () => changeCard(-1));
    }
    if (nextBtn) {
      nextBtn.addEventListener('click', () => changeCard(1));
    }
    if (knowBtn) {
      knowBtn.addEventListener('click', () => {
        const card = state.flashcards[state.currentCardIndex];
        if (card) state.knownCards.add(card.id);
        localStorage.setItem('sa_bpmn_known_cards', JSON.stringify(Array.from(state.knownCards)));
        changeCard(1);
      });
    }
    if (dontKnowBtn) {
      dontKnowBtn.addEventListener('click', () => {
        const card = state.flashcards[state.currentCardIndex];
        if (card) state.knownCards.delete(card.id);
        localStorage.setItem('sa_bpmn_known_cards', JSON.stringify(Array.from(state.knownCards)));
        changeCard(1);
      });
    }

    // Клавиатурные стрелки
    window.addEventListener('keydown', (e) => {
      if (state.activeTab !== 'flashcards') return;
      if (e.code === 'Space') {
        e.preventDefault();
        flipCard();
      } else if (e.code === 'ArrowRight') {
        changeCard(1);
      } else if (e.code === 'ArrowLeft') {
        changeCard(-1);
      }
    });

    renderFlashcard();
  }

  function flipCard() {
    const inner = document.getElementById('flashcard-inner');
    if (!inner) return;
    state.isCardFlipped = !state.isCardFlipped;
    if (state.isCardFlipped) {
      inner.classList.add('rotate-y-180');
    } else {
      inner.classList.remove('rotate-y-180');
    }
  }

  function changeCard(delta) {
    if (state.flashcards.length === 0) return;
    state.currentCardIndex = (state.currentCardIndex + delta + state.flashcards.length) % state.flashcards.length;
    state.isCardFlipped = false;
    const inner = document.getElementById('flashcard-inner');
    if (inner) inner.classList.remove('rotate-y-180');
    renderFlashcard();
  }

  function renderFlashcard() {
    if (!state.flashcards || state.flashcards.length === 0) return;
    const card = state.flashcards[state.currentCardIndex];
    if (!card) return;

    const catEl = document.getElementById('flashcard-category');
    const frontEl = document.getElementById('flashcard-front');
    const backEl = document.getElementById('flashcard-back');
    const counterEl = document.getElementById('fc-counter');

    if (catEl) catEl.innerText = `${card.category} • ${card.tag}`;
    if (frontEl) frontEl.innerText = card.question;
    if (backEl) backEl.innerText = card.answer;
    if (counterEl) counterEl.innerText = `${state.currentCardIndex + 1} / ${state.flashcards.length}`;
  }

  // --------------------------------------------------------------------------
  // ЭКЗАМЕНАЦИОННЫЙ ТРЕНАЖЕР (QUIZ)
  // --------------------------------------------------------------------------
  function renderQuiz() {
    const container = document.getElementById('quiz-container');
    if (!container || !window.APP_DATA || !window.APP_DATA.quiz) return;

    const questions = window.APP_DATA.quiz;
    if (state.quizIndex >= questions.length) {
      renderQuizResults();
      return;
    }

    const q = questions[state.quizIndex];

    container.innerHTML = `
      <div class="mb-4 flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
        <span class="font-bold text-indigo-600 dark:text-indigo-400 uppercase tracking-wider">
          Вопрос ${state.quizIndex + 1} из ${questions.length}
        </span>
        <span class="font-mono font-semibold">Счет: ${state.quizScore}</span>
      </div>

      <div class="w-full bg-slate-100 dark:bg-slate-700 h-1.5 rounded-full mb-6 overflow-hidden">
        <div class="bg-indigo-600 h-1.5 transition-all duration-300" style="width: ${(state.quizIndex / questions.length) * 100}%"></div>
      </div>

      <h3 class="text-base sm:text-lg font-bold text-slate-900 dark:text-white mb-5 leading-snug">
        ${q.question}
      </h3>

      <div class="space-y-3 mb-6" id="quiz-options">
        ${q.options.map((opt, idx) => `
          <button data-opt-idx="${idx}" class="quiz-opt-btn w-full text-left p-3.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/50 dark:bg-slate-800/80 hover:bg-indigo-50/50 dark:hover:bg-slate-700/60 text-xs sm:text-sm text-slate-800 dark:text-slate-200 transition flex items-start gap-3">
            <span class="w-6 h-6 rounded-full border border-slate-300 dark:border-slate-600 flex items-center justify-center font-bold text-xs shrink-0 mt-0.5">
              ${['A', 'B', 'C', 'D'][idx]}
            </span>
            <span class="leading-relaxed">${opt}</span>
          </button>
        `).join('')}
      </div>

      <div id="quiz-explanation" class="hidden p-4 rounded-xl mb-6 text-xs sm:text-sm"></div>

      <div class="flex justify-end">
        <button id="quiz-next-btn" class="hidden px-5 py-2.5 rounded-lg bg-indigo-600 text-white font-bold text-xs hover:bg-indigo-700 transition shadow-sm">
          ${state.quizIndex === questions.length - 1 ? 'Завершить тест' : 'Следующий вопрос →'}
        </button>
      </div>
    `;

    state.isAnswered = false;
    state.selectedOption = null;

    container.querySelectorAll('.quiz-opt-btn').forEach(btn => {
      btn.addEventListener('click', (e) => {
        if (state.isAnswered) return;
        const idx = parseInt(e.currentTarget.dataset.optIdx, 10);
        handleQuizAnswer(idx, q);
      });
    });

    document.getElementById('quiz-next-btn')?.addEventListener('click', () => {
      state.quizIndex++;
      renderQuiz();
    });
  }

  function handleQuizAnswer(selectedIdx, q) {
    state.isAnswered = true;
    state.selectedOption = selectedIdx;

    const optButtons = document.querySelectorAll('.quiz-opt-btn');
    const explBox = document.getElementById('quiz-explanation');
    const nextBtn = document.getElementById('quiz-next-btn');

    optButtons.forEach((btn, idx) => {
      btn.disabled = true;
      if (idx === q.correct) {
        btn.classList.remove('border-slate-200', 'dark:border-slate-700', 'bg-slate-50/50');
        btn.classList.add('border-emerald-500', 'bg-emerald-50', 'dark:bg-emerald-950/40', 'text-emerald-900', 'dark:text-emerald-200', 'font-semibold');
      } else if (idx === selectedIdx && selectedIdx !== q.correct) {
        btn.classList.remove('border-slate-200', 'dark:border-slate-700', 'bg-slate-50/50');
        btn.classList.add('border-rose-500', 'bg-rose-50', 'dark:bg-rose-950/40', 'text-rose-900', 'dark:text-rose-200');
      }
    });

    if (selectedIdx === q.correct) {
      state.quizScore++;
      explBox.className = 'p-4 rounded-xl mb-6 text-xs sm:text-sm bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-300 dark:border-emerald-800 text-emerald-900 dark:text-emerald-200';
      explBox.innerHTML = `<strong>Верно!</strong> ${q.explanation}`;
    } else {
      explBox.className = 'p-4 rounded-xl mb-6 text-xs sm:text-sm bg-rose-50 dark:bg-rose-950/50 border border-rose-300 dark:border-rose-800 text-rose-900 dark:text-rose-200';
      explBox.innerHTML = `<strong>Ошибка!</strong> ${q.explanation}`;
    }
    explBox.classList.remove('hidden');
    if (nextBtn) nextBtn.classList.remove('hidden');
  }

  function renderQuizResults() {
    const container = document.getElementById('quiz-container');
    if (!container || !window.APP_DATA) return;

    const total = window.APP_DATA.quiz.length;
    const score = state.quizScore;
    const pct = Math.round((score / total) * 100);

    let message = 'Отличный результат! Вы полностью готовы к защите работы №5.';
    if (pct < 70) message = 'Рекомендуем повторить теорию и пройти карточки еще раз.';

    container.innerHTML = `
      <div class="text-center py-6">
        <div class="w-16 h-16 rounded-full bg-indigo-100 dark:bg-indigo-900/60 text-indigo-600 dark:text-indigo-400 flex items-center justify-center text-3xl font-black mx-auto mb-4">
          ${pct >= 70 ? '🎯' : '📚'}
        </div>
        <h3 class="text-xl font-bold text-slate-900 dark:text-white mb-2">
          Тестирование завершено!
        </h3>
        <p class="text-sm text-slate-500 dark:text-slate-400 mb-6">
          ${message}
        </p>

        <div class="inline-flex items-baseline gap-2 bg-slate-50 dark:bg-slate-900/80 px-6 py-4 rounded-2xl border border-slate-200 dark:border-slate-700 mb-8">
          <span class="text-4xl font-black text-indigo-600 dark:text-indigo-400">${score}</span>
          <span class="text-slate-400 text-base">/ ${total} баллов (${pct}%)</span>
        </div>

        <div>
          <button id="quiz-restart-btn" class="px-6 py-2.5 rounded-lg bg-indigo-600 text-white font-bold text-xs hover:bg-indigo-700 transition shadow-sm">
            Пройти тест заново
          </button>
        </div>
      </div>
    `;

    document.getElementById('quiz-restart-btn')?.addEventListener('click', () => {
      state.quizIndex = 0;
      state.quizScore = 0;
      renderQuiz();
    });
  }

  // --------------------------------------------------------------------------
  // ГЛОБАЛЬНЫЙ ПОИСК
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

    const theorySearch = document.getElementById('theory-search');
    if (theorySearch) {
      theorySearch.addEventListener('input', () => {
        renderTheory();
      });
    }
  }

  // --------------------------------------------------------------------------
  // ИНИЦИАЛИЗАЦИЯ ПРИЛОЖЕНИЯ (ENTRY POINT)
  // --------------------------------------------------------------------------
  document.addEventListener('DOMContentLoaded', () => {
    initTheme();
    initTabs();
    initAnswerMode();
    initSearch();
    initGatewaySimulator();
    initFlashcards();

    // Первоначальный рендер
    renderQuestions();
    updateProgressHeader();
  });

})();
