/* 제작대 영어 퀴즈 — 제작대(3x3)에서 결과물을 꺼낼 때마다 영어 문제를 맞혀야 합니다.
   classes.js 의 SlotCrafting.canTakeStack 에서 window.__craftQuizGate() 를 호출합니다. */
(function () {
	"use strict";

	var QUESTIONS = [
		// 단어 뜻
		["'apple' 의 뜻은?", ["사과", "배", "포도", "귤"], 0],
		["'library' 의 뜻은?", ["도서관", "서점", "학교", "병원"], 0],
		["'beautiful' 의 뜻은?", ["아름다운", "무서운", "느린", "무거운"], 0],
		["'borrow' 의 뜻은?", ["빌리다", "빌려주다", "팔다", "사다"], 0],
		["'dangerous' 의 뜻은?", ["위험한", "안전한", "쉬운", "조용한"], 0],
		["'expensive' 의 뜻은?", ["비싼", "싼", "작은", "오래된"], 0],
		["'knowledge' 의 뜻은?", ["지식", "기억", "습관", "경험"], 0],
		["'future' 의 뜻은?", ["미래", "과거", "현재", "어제"], 0],
		["'weather' 의 뜻은?", ["날씨", "계절", "온도", "바람"], 0],
		["'remember' 의 뜻은?", ["기억하다", "잊다", "잃다", "찾다"], 0],
		["'improve' 의 뜻은?", ["향상시키다", "무너뜨리다", "숨기다", "나누다"], 0],
		["'necessary' 의 뜻은?", ["필요한", "불가능한", "특별한", "비밀의"], 0],
		["'visit' 의 뜻은?", ["방문하다", "떠나다", "청소하다", "그리다"], 0],
		["'enough' 의 뜻은?", ["충분한", "부족한", "넓은", "깊은"], 0],
		["'promise' 의 뜻은?", ["약속", "거짓말", "선물", "질문"], 0],
		["'environment' 의 뜻은?", ["환경", "정부", "건물", "도로"], 0],
		["'strange' 의 뜻은?", ["이상한", "평범한", "강한", "친절한"], 0],
		["'journey' 의 뜻은?", ["여행", "직업", "계획", "숙제"], 0],
		["'delicious' 의 뜻은?", ["맛있는", "매운", "차가운", "더러운"], 0],
		["'forest' 의 뜻은?", ["숲", "사막", "바다", "언덕"], 0],
		// 반의어/동의어
		["'hot' 의 반대말은?", ["cold", "warm", "big", "fast"], 0],
		["'early' 의 반대말은?", ["late", "soon", "quick", "first"], 0],
		["'increase' 의 반대말은?", ["decrease", "improve", "repeat", "add"], 0],
		["'difficult' 와 뜻이 비슷한 단어는?", ["hard", "easy", "cheap", "quiet"], 0],
		["'begin' 과 뜻이 비슷한 단어는?", ["start", "finish", "stop", "close"], 0],
		["'huge' 와 뜻이 비슷한 단어는?", ["very big", "very small", "very old", "very new"], 0],
		// 영어 → 영어
		["Which word is a fruit?", ["banana", "carrot", "potato", "onion"], 0],
		["Which word is an animal?", ["tiger", "table", "pencil", "window"], 0],
		["Which word is a color?", ["purple", "circle", "Monday", "winter"], 0],
		["Which word is a day of the week?", ["Friday", "April", "summer", "morning"], 0],
		["Which one is a season?", ["autumn", "Sunday", "July", "noon"], 0],
		["Which one do you wear on your feet?", ["shoes", "gloves", "scarf", "cap"], 0],
		["Which one is a number?", ["seventeen", "yellow", "Tuesday", "kitchen"], 0],
		// 문법 빈칸
		["She ___ to school every day.", ["goes", "go", "going", "gone"], 0],
		["I ___ a student.", ["am", "is", "are", "be"], 0],
		["They ___ playing soccer now.", ["are", "is", "am", "be"], 0],
		["He ___ breakfast yesterday.", ["ate", "eat", "eats", "eating"], 0],
		["There ___ two books on the desk.", ["are", "is", "am", "be"], 0],
		["I have ___ apple.", ["an", "a", "the", "two"], 0],
		["This is ___ umbrella.", ["an", "a", "some", "many"], 0],
		["My brother is ___ than me.", ["taller", "tall", "tallest", "more tall"], 0],
		["She is the ___ girl in my class.", ["smartest", "smart", "smarter", "more smart"], 0],
		["I ___ pizza. It is my favorite food.", ["like", "likes", "liking", "liked to"], 0],
		["We ___ to the park last Sunday.", ["went", "go", "goes", "going"], 0],
		["Can you ___ the piano?", ["play", "plays", "playing", "played"], 0],
		["Please ___ quiet in the library.", ["be", "is", "are", "am"], 0],
		["How ___ water do you drink a day?", ["much", "many", "few", "a lot"], 0],
		["How ___ students are in your class?", ["many", "much", "little", "a little"], 0],
		["I'm looking forward ___ you.", ["to seeing", "to see", "see", "seeing"], 0],
		["If it rains tomorrow, I ___ at home.", ["will stay", "stayed", "staying", "stays"], 0],
		["The book ___ by many people.", ["is read", "reads", "reading", "read to"], 0],
		["She asked me ___ I was going.", ["where", "what", "who", "whose"], 0],
		["He is good ___ math.", ["at", "on", "to", "of"], 0],
		["I'm interested ___ music.", ["in", "at", "on", "for"], 0],
		["My birthday is ___ May.", ["in", "on", "at", "by"], 0],
		["The class starts ___ 9 o'clock.", ["at", "in", "on", "for"], 0],
		// 일상 표현
		["'How are you?' 에 대한 알맞은 대답은?", ["I'm fine, thank you.", "You're welcome.", "See you later.", "I'm twelve."], 0],
		["'Thank you.' 에 대한 알맞은 대답은?", ["You're welcome.", "Nice to meet you.", "I'm sorry.", "Good night."], 0],
		["'Nice to meet you.' 에 대한 알맞은 대답은?", ["Nice to meet you, too.", "Goodbye.", "I don't know.", "Me neither."], 0],
		["'What time is it?' 의 뜻은?", ["몇 시예요?", "어디 가요?", "누구예요?", "뭐 먹어요?"], 0],
		["'I'm sorry.' 와 같은 상황에서 쓰는 말은?", ["사과할 때", "인사할 때", "주문할 때", "축하할 때"], 0],
		["'Good night.' 은 언제 쓰나요?", ["자기 전 인사", "아침 인사", "식사 전 인사", "만났을 때 인사"], 0]
	];

	var grantMs = 20000;      // 정답 후 이 시간 안에 결과물을 꺼내야 함
	var reuseMs = 900;        // 같은 클릭(클라이언트+서버 처리) 중복 검사 방지
	var grant = null;         // {expires, usedAt}
	var modal = null;
	var lastIndex = -1;
	var score = 0, tried = 0;

	function shuffle(arr) {
		for (var i = arr.length - 1; i > 0; i--) {
			var j = Math.floor(Math.random() * (i + 1));
			var t = arr[i]; arr[i] = arr[j]; arr[j] = t;
		}
		return arr;
	}

	function pickQuestion() {
		// 첨부된 학습지(Lesson 7/8)에서 만든 문제 은행이 있으면 그것을 사용
		if (window.__shQuizBank) {
			var bq = window.__shQuizBank.mc();
			return { text: bq.text, options: bq.options };
		}
		var i;
		do { i = Math.floor(Math.random() * QUESTIONS.length); } while (i === lastIndex && QUESTIONS.length > 1);
		lastIndex = i;
		var q = QUESTIONS[i];
		var opts = q[1].map(function (text, idx) { return { text: text, ok: idx === q[2] }; });
		return { text: q[0], options: shuffle(opts) };
	}

	function el(tag, css, text) {
		var e = document.createElement(tag);
		if (css) e.style.cssText = css;
		if (text != null) e.textContent = text;
		return e;
	}

	function swallowKeys(e) {
		if (!modal) return;
		var n = e.keyCode - 48; // 1~4 로 선택
		if (e.type === "keydown" && n >= 1 && n <= 4 && modal.choose) modal.choose(n - 1);
		if (e.type === "keydown" && e.key === "Escape" && modal.close) modal.close();
		e.stopImmediatePropagation();
		e.preventDefault();
	}

	function toast(msg, ok) {
		var t = el("div", "position:fixed;left:50%;top:14%;transform:translateX(-50%);z-index:2147483647;padding:10px 18px;" +
			"font:bold 16px/1.3 'Malgun Gothic',sans-serif;color:#fff;border:3px solid #000;pointer-events:none;" +
			"background:" + (ok ? "#3a8c2f" : "#a33") + ";box-shadow:inset -3px -3px 0 rgba(0,0,0,.35),inset 3px 3px 0 rgba(255,255,255,.25);", msg);
		document.body.appendChild(t);
		setTimeout(function () { if (t.parentNode) t.parentNode.removeChild(t); }, 2200);
	}

	function releasePointer() {
		try { if (document.exitPointerLock) document.exitPointerLock(); } catch (e) {}
	}

	function showQuiz() {
		if (modal) return;
		releasePointer();

		var overlay = el("div", "position:fixed;inset:0;z-index:2147483646;background:rgba(0,0,0,.6);display:flex;align-items:center;justify-content:center;");
		var box = el("div", "width:min(92vw,520px);padding:18px 20px 16px;background:#c6c6c6;color:#222;border:4px solid #000;" +
			"box-shadow:inset -4px -4px 0 #555,inset 4px 4px 0 #fff;font-family:'Malgun Gothic','Apple SD Gothic Neo',sans-serif;image-rendering:pixelated;");
		var head = el("div", "display:flex;justify-content:space-between;align-items:center;margin-bottom:10px;");
		head.appendChild(el("div", "font-weight:bold;font-size:15px;", "🔨 제작대 영어 퀴즈"));
		var scoreEl = el("div", "font-size:13px;color:#444;", "");
		head.appendChild(scoreEl);
		box.appendChild(head);
		var qEl = el("div", "background:#8b8b8b;color:#fff;padding:14px;font-size:19px;font-weight:bold;border:3px solid #373737;margin-bottom:12px;text-shadow:2px 2px 0 #3f3f3f;min-height:28px;");
		box.appendChild(qEl);
		var list = el("div", "display:grid;grid-template-columns:1fr 1fr;gap:8px;");
		box.appendChild(list);
		var info = el("div", "margin-top:12px;font-size:13px;color:#333;min-height:18px;", "정답을 맞히면 제작 결과물을 꺼낼 수 있어요. (키보드 1~4 도 가능)");
		box.appendChild(info);
		var cancel = el("button", "margin-top:8px;padding:6px 14px;font:bold 13px 'Malgun Gothic',sans-serif;cursor:pointer;background:#8b8b8b;color:#fff;border:3px solid #000;", "취소 (Esc)");
		box.appendChild(cancel);
		overlay.appendChild(box);
		document.body.appendChild(overlay);

		var state = { locked: false, buttons: [], q: null };
		modal = state;

		function updateScore() { scoreEl.textContent = "맞힌 문제 " + score + " / " + tried; }

		function close() {
			window.removeEventListener("keydown", swallowKeys, true);
			window.removeEventListener("keyup", swallowKeys, true);
			window.removeEventListener("keypress", swallowKeys, true);
			if (overlay.parentNode) overlay.parentNode.removeChild(overlay);
			modal = null;
		}
		state.close = close;

		function load() {
			state.q = pickQuestion();
			state.locked = false;
			qEl.textContent = state.q.text; qEl.style.whiteSpace = "pre-wrap";
			list.innerHTML = "";
			state.buttons = [];
			state.q.options.forEach(function (o, idx) {
				var b = el("button", "padding:11px 8px;font:bold 15px 'Malgun Gothic',sans-serif;cursor:pointer;text-align:left;" +
					"background:#8b8b8b;color:#fff;border:3px solid #000;box-shadow:inset -3px -3px 0 #555,inset 3px 3px 0 #bbb;text-shadow:1px 1px 0 #333;", (idx + 1) + ". " + o.text);
				b.addEventListener("click", function () { state.choose(idx); });
				list.appendChild(b);
				state.buttons.push(b);
			});
			updateScore();
		}

		state.choose = function (idx) {
			if (state.locked || !state.q.options[idx]) return;
			state.locked = true;
			tried++;
			var chosen = state.buttons[idx];
			if (state.q.options[idx].ok) {
				score++;
				chosen.style.background = "#3a8c2f";
				info.textContent = "정답! 이제 제작 결과물을 클릭하세요.";
				grant = { expires: Date.now() + grantMs, usedAt: 0 };
				updateScore();
				setTimeout(function () { close(); toast("정답! 결과물을 꺼내세요", true); }, 600);
			} else {
				chosen.style.background = "#a33";
				state.buttons.forEach(function (b, i) { if (state.q.options[i].ok) b.style.background = "#3a8c2f"; });
				info.textContent = "오답! 정답은 초록색이에요. 새 문제를 풀어보세요…";
				updateScore();
				setTimeout(function () { if (modal === state) load(); }, 1500);
			}
		};

		cancel.addEventListener("click", close);
		window.addEventListener("keydown", swallowKeys, true);
		window.addEventListener("keyup", swallowKeys, true);
		window.addEventListener("keypress", swallowKeys, true);
		load();
	}

	// 제작 결과물을 꺼내도 되는지: 1(허용) / 0(거부 + 퀴즈 표시)
	window.__craftQuizGate = function () {
		var now = Date.now();
		if (grant) {
			if (grant.usedAt) {
				if (now - grant.usedAt < reuseMs) return 1;
				grant = null;
			} else if (now < grant.expires) {
				grant.usedAt = now;
				return 1;
			} else {
				grant = null;
			}
		}
		showQuiz();
		return 0;
	};
	window.__craftQuizQuestions = QUESTIONS.length;
})();
