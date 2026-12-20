/* shinjaewon 영어 문제 은행 — 첨부된 학습지(Lesson 7 Let's Enjoy Festivals / Lesson 8 Time Travel)의
   어휘·문법·독해 내용으로 만든 문제들입니다.
   window.__shQuizBank.mc()  : 객관식 {kind:"mc", text, options:[{text,ok}]}
   window.__shQuizBank.sub() : 주관식 {kind:"sub", text, hint, answers:[...], check(str)} */
(function () {
	"use strict";

	// [영단어, 한글 뜻(없으면 null), 영어 뜻풀이]
	var VOCAB = [
		// Lesson 7
		["celebrate", "축하하다, 기념하다", "to show that a day or an event is important by doing something special"],
		["take place", "개최되다, 열리다", "to happen"],
		["parade", "퍼레이드, 행진", "a line of people or vehicles moving together through a public place in order to celebrate an important day or event"],
		["fireworks", "불꽃놀이", "the pattern of colorful explosions in the air planned as a show"],
		["giant", "거대한", "very large"],
		["statue", "조각상", "a large art object of a person or an animal that is made from a hard material like stone or metal"],
		["burn", "태우다", "to destroy, damage, injure or kill somebody or something by fire"],
		["symbolize", "상징하다", "to represent something"],
		["decorate", "장식하다, 꾸미다", "to make something look more attractive by putting things on it"],
		["pole", "기둥, 막대기", "a long, thin stick of wood or metal that is often used to support something"],
		["altar", "제단", "a type of table used in ceremonies"],
		["skeleton", "해골", "the structure of bones that support the body of a person or an animal"],
		["reindeer", "순록", "a type of deer that lives in the northern parts of Europe, Asia, and North America"],
		["participate", "참여하다", "to take part in or become involved in an activity"],
		["costume", "의상, 복장", "the clothes worn by actors in a play or film, or worn by somebody to look like somebody or something else"],
		["possible", "가능한", "able to be done or achieved"],
		["matter", "중요하다", "to be important"],
		["puzzle", "퍼즐", "a game or problem that you have to think about carefully to solve"],
		["recipe", "요리법", "directions for cooking food"],
		["hardly", "거의 ~않다", "used to say that something was almost not possible or almost did not happen"],
		["dress up", "차려입다", "to put formal or fancy clothes on"],
		["hold", "개최하다", "to organize and cause an event, meeting, performance, or competition to take place"],
		["various", "다양한", "several different; many different types of"],
		// Lesson 8
		["appear", "나타나다", "to start to be seen"],
		["at any time", "언제든지", "at a time that is not fixed"],
		["breathe", "숨 쉬다", "to take air into your body and let it out again"],
		["by accident", "우연히", "in a way that is not planned"],
		["cause", "일으키다", "to make something happen"],
		["confused", "혼란스러워하는", "unable to think clearly or to understand something"],
		["dinosaur", "공룡", "a very big type of animal that lived on Earth millions of years ago"],
		["except", "~을 제외하고", "not including"],
		["fog", "안개", "cloudy air near the ground that is difficult to see through"],
		["foolish", "어리석은", "silly or not showing good sense"],
		["founder", "설립자", "a person who starts an organization, institution, etc."],
		["instruction", "지시", "something that somebody tells you to do"],
		["jungle", "정글", "an area of tropical forest where trees and plants grow very thickly"],
		["million", "100만", "the number 1,000,000"],
		["mud", "진흙", "wet earth that is soft and sticky"],
		["path", "길", "a narrow road for people or animals to walk on"],
		["present", "현재", "the period of time that is happening now"],
		["president", "대통령", "the official leader of a country that does not have a king or queen"],
		["roar", null, "a loud, deep sound"],
		["scared", null, "feeling afraid or worried"],
		["shocked", "충격을 받은", "feeling very upset or surprised"],
		["silence", "침묵", "the state of not speaking or making noise"],
		["stare", "응시하다", "to look directly at someone or something for a long time"],
		["suddenly", "갑자기", "very quickly and unexpectedly"],
		["terrified", null, "very frightened"],
		["toward", "~을 향하여", "in the direction of something"],
		["unthinkable", "상상할 수 없는", "impossible to imagine or accept"],
		["whisper", "속삭이다", "to speak very quietly so that only the person close to you can hear you"]
	];

	// 문법/독해 빈칸 객관식: [문장, 정답, 오답3개]
	var CLOZE = [
		["_____ the festival, people enjoy parades and fireworks.", "During", ["For", "While", "Because"]],
		["_____ it was raining, we stayed at home.", "While", ["During", "For", "Because of"]],
		["We have lived in Seoul _____ 2019.", "since", ["for", "during", "ago"]],
		["I have learned French _____ three years.", "for", ["since", "during", "ago"]],
		["_____ the sun hardly sets, people can enjoy the festival all night long.", "Because", ["Because of", "During", "While"]],
		["_____ of the sun, people can enjoy the festival all night.", "Because", ["While", "During", "Though"]],
		["It is fun _____ play with friends.", "to", ["for", "of", "at"]],
		["It is nice _____ help others.", "to", ["help", "helping", "of"]],
		["It is important _____ study English every day.", "to", ["studying", "study", "for"]],
		["She has just _____ her homework.", "finished", ["finish", "finishing", "finishes"]],
		["I have _____ been to Jeju-do twice.", "already", ["ago", "yesterday", "last"]],
		["We haven't eaten dinner _____.", "yet", ["ago", "last", "tomorrow"]],
		["There is _____ interesting on TV today.", "nothing", ["anything", "no", "none"]],
		["I need something cold _____ drink.", "to", ["for", "of", "at"]],
		["People call this day _____ Day of the Dead.", "the", ["a", "an", "of"]],
		["Her friends call _____ Sunny.", "her", ["she", "hers", "herself"]],
		["Americans call LA the _____ of angels.", "city", ["cities", "country", "town"]],
		["We call Mars the Red _____.", "Planet", ["Star", "Sun", "Moon"]],
		["Many Mexicans believe _____ once a year dead people come back home.", "that", ["what", "who", "it"]],
		["To welcome dead people, Mexicans _____ a festival on November 1 and 2.", "hold", ["hear", "hurt", "hide"]],
		["People _____ up like skeletons and hold big parades.", "dress", ["put", "take", "wake"]],
		["Visitors can enjoy various winter sports _____ Alaskan traditional games.", "and", ["but", "so", "or"]],
		["Is it _____ to do so?", "possible", ["possibly", "possibility", "impossibly"]],
		["It _____ matter.", "doesn't", ["don't", "isn't", "hasn't"]],
		["Have you _____ visited London before?", "ever", ["yet", "just", "ago"]],
		["It is _____ to run across the street.", "dangerous", ["dangerously", "danger", "dangers"]],
		["Which do you like _____, the T-shirt or the cap?", "better", ["good", "best", "well"]]
	];

	// 주관식: 한글 문장 → 영어 문장
	var SUB = [
		["다른 사람을 도와주는 것은 기분 좋은 일이다.", "help, nice, to, others", ["It is nice to help others", "To help others is nice"]],
		["규칙적으로 운동하는 것은 필요하다.", "regularly, exercise, necessary, to", ["It is necessary to exercise regularly", "To exercise regularly is necessary"]],
		["무언가 새로운 것을 배우는 것은 재미있다.", "fun, to, is, something new, learn", ["It is fun to learn something new", "To learn something new is fun"]],
		["한국에서 매일 밥을 먹는 것은 흔한 일이다.", "common, eat rice", ["It is common to eat rice every day in Korea"]],
		["밤에 혼자 수영하는 것은 위험한가요?", "dangerous, alone", ["Is it dangerous to swim alone at night"]],
		["수학여행을 가는 것은 신나는 일이다.", "go on a school trip, exciting", ["It is exciting to go on a school trip"]],
		["공원에서 산책하는 것은 마음을 편안하게 한다.", "relaxing, take a walk", ["It is relaxing to take a walk in the park"]],
		["책을 많이 읽는 것은 중요한가요?", "read a lot of books, important", ["Is it important to read a lot of books"]],
		["나쁜 습관을 고치는 것은 쉽지 않다.", "not, break", ["It is not easy to break bad habits", "It isn't easy to break bad habits"]],
		["매일 영어를 공부하는 것은 중요하다.", "important, study", ["It is important to study English every day"]],
		["나는 내 고양이를 Milo라고 부른다.", "my cat, call, Milo", ["I call my cat Milo"]],
		["사람들은 이 음식을 불고기라고 부른다.", "bulgogi, this food", ["People call this food bulgogi"]],
		["베트남 사람들은 그 모자를 non la라고 부른다.", "Vietnamese people, non la, the hat", ["Vietnamese people call the hat non la", "Vietnamese people call this hat non la"]],
		["Tim은 자신의 개를 가족의 일원이라고 부른다.", "his dog, a family member", ["Tim calls his dog a family member"]],
		["많은 사람들은 그 배우를 전설이라고 부른다.", "that actor, a legend", ["Many people call that actor a legend"]],
		["사람들은 그 소년을 천재라고 부른다.", "call, the boy, a genius", ["People call the boy a genius"]],
		["미국 사람들은 LA를 천사의 도시라고 부른다.", "call, the city of angels", ["Americans call LA the city of angels"]],
		["우리는 화성을 붉은 행성이라고 부른다.", "call, Mars, the Red Planet", ["We call Mars the Red Planet"]],
		["우리는 아직 저녁을 먹지 않았다.", "eat, dinner, yet", ["We haven't eaten dinner yet", "We have not eaten dinner yet"]],
		["나는 제주도에 두 번 가 본 적이 있다.", "be, Jeju-do, twice", ["I have been to Jeju-do twice"]],
		["그녀는 막 자신의 숙제를 끝냈다.", "just, finish, homework", ["She has just finished her homework"]],
		["그녀는 식당에서 태국 음식을 먹어 본 적이 있다.", "try, Thai food, a restaurant", ["She has tried eating Thai food at a restaurant"]],
		["나의 여동생은 두 달 동안 커피숍에서 일해 왔다.", "work, the coffee shop, for two months", ["My sister has worked at the coffee shop for two months"]],
		["오늘은 TV에 재미있는 것이 없다.", "nothing, interesting", ["There is nothing interesting on TV today"]],
		["그는 건강에 좋지 않은 어떤 것도 먹지 않는다.", "never, anything, unhealthy", ["He never eats anything unhealthy"]],
		["내 컴퓨터에 무언가 잘못된 것이 있다.", "something, wrong", ["There is something wrong with my computer"]],
		["축제 기간 동안 사람들은 퍼레이드와 불꽃놀이를 즐긴다.", "during, enjoy, parades, fireworks", ["During the festival, people enjoy parades and fireworks", "During the festival people enjoy parades and fireworks"]],
		["발렌시아 사람들은 Fallas 축제로 봄이 오는 것을 기념한다.", "celebrate, the coming of spring", ["People in Valencia celebrate the coming of spring with the Fallas festival"]],
		["이 축제는 3월 15일부터 19일까지 열린다.", "take place, from, to", ["This festival takes place from March 15 to 19"]],
		["도시 곳곳에서 수백 개의 조각상들을 볼 수 있다.", "hundreds, all over", ["You can find hundreds of them all over the city"]],
		["그들은 이 축제를 Midsummer 축제라고 부른다.", "call, it", ["They call it the Midsummer festival"]],
		["그들은 이날을 Day of the Dead라고 부른다.", "call, this day", ["They call this day the Day of the Dead"]],
		["그들은 죽은 사람들을 기억하는 것이 중요하다고 믿는다.", "believe, important, remember", ["They believe it is important to remember dead people", "They believe that it is important to remember dead people"]],
		["그렇게 하는 것이 가능할까?", "possible, do so", ["Is it possible to do so"]],
		["스웨덴의 겨울은 길고 어두워서, 그곳 사람들은 여름을 특히 환영한다.", "long, dark, especially, welcome", ["Winter in Sweden is long and dark, so the people there especially welcome summer", "Winter in Sweden is long and dark so the people there especially welcome summer"]]
	];

	function shuffle(a) {
		for (var i = a.length - 1; i > 0; i--) {
			var j = Math.floor(Math.random() * (i + 1)), t = a[i]; a[i] = a[j]; a[j] = t;
		}
		return a;
	}
	function pick(arr, n, not) {
		var pool = arr.filter(function (x) { return x !== not; });
		return shuffle(pool).slice(0, n);
	}
	function opts(correct, wrongs) {
		return shuffle([{ text: correct, ok: true }].concat(wrongs.map(function (w) { return { text: w, ok: false }; })));
	}

	var last = "";
	function mcVocab() {
		var v = VOCAB[Math.floor(Math.random() * VOCAB.length)];
		var withKo = VOCAB.filter(function (x) { return x[1]; });
		var kind = v[1] ? Math.floor(Math.random() * 3) : 2;
		if (kind === 0) {
			return { text: "'" + v[0] + "' 의 뜻은?", options: opts(v[1], pick(withKo, 3, v).map(function (x) { return x[1]; })) };
		}
		if (kind === 1) {
			return { text: "'" + v[1] + "' 을(를) 영어로?", options: opts(v[0], pick(VOCAB, 3, v).map(function (x) { return x[0]; })) };
		}
		return { text: "Which word means:\n\"" + v[2] + "\"", options: opts(v[0], pick(VOCAB, 3, v).map(function (x) { return x[0]; })) };
	}
	function mcCloze() {
		var c = CLOZE[Math.floor(Math.random() * CLOZE.length)];
		return { text: "빈칸에 알맞은 말은?\n" + c[0], options: opts(c[1], c[2]) };
	}

	// 정답 비교용: 소문자, 축약형 풀기, 문장부호 제거, 공백 정리
	function norm(s) {
		s = String(s).toLowerCase().replace(/[‘’´`]/g, "'");
		s = s.replace(/\b(is|are|was|were|have|has|had|do|does|did|would|could|should|must)n't\b/g, "$1 not");
		s = s.replace(/\bcan't\b/g, "can not").replace(/\bcannot\b/g, "can not").replace(/\bwon't\b/g, "will not");
		s = s.replace(/[^a-z0-9' \-]/g, " ").replace(/'/g, "");
		return s.replace(/\s+/g, " ").trim();
	}

	window.__shQuizBank = {
		count: VOCAB.length * 3 + CLOZE.length + SUB.length,
		mc: function () {
			var q, tries = 0;
			do {
				q = Math.random() < 0.7 ? mcVocab() : mcCloze();
				tries++;
			} while (q.text === last && tries < 8);
			last = q.text;
			q.kind = "mc";
			return q;
		},
		sub: function () {
			var i, tries = 0, q;
			do { i = Math.floor(Math.random() * SUB.length); q = SUB[i]; tries++; } while (q[0] === last && tries < 8);
			last = q[0];
			var answers = q[2];
			return {
				kind: "sub",
				text: "영어로 써 보세요:\n" + q[0],
				hint: "힌트: " + q[1],
				answers: answers,
				check: function (str) {
					var n = norm(str);
					for (var k = 0; k < answers.length; k++) if (norm(answers[k]) === n) return true;
					return false;
				}
			};
		},
		norm: norm
	};
})();
