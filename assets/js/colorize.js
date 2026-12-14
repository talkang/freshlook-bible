/* =========================================================
   colorize.js — 사용자 색상 코드 엔진 (규칙 기반)
   모드: 'all' | 'essential' | 'plain'
   ========================================================= */
(function (global) {
  'use strict';

  const NUM = '일이삼사오육칠팔구십백천만억';
  const NUM_ONLY_RE = /[일이삼사오육칠팔구십백천만억]{2,}/;
  const NUMWORD_RE = /(한|두|세|네|다섯|여섯|일곱|여덟|아홉|열|스물|서른|마흔|쉰|예순|일흔|여든|아흔|몇|여러)/;

  /* ---------- 지명 사전 (성경에 자주 나오는 이름) ---------- */
  const PLACES = [
    '예루살렘','갈릴리','사마리아','유대','베들레헴','나사렛','가나안','에덴','이집트','애굽',
    '바빌론','바빌로니아','니느웨','다마스쿠스','유프라테스','티그리스','요단','홍해','시내 산',
    '시온','헤브론','세겜','벧엘','베델','여리고','기브온','아스글론','가사','에크론','아스돗',
    '블레셋','모압','암몬','에돔','시돈','두로','라오디게아','에베소','빌립보','데살로니가','고린도',
    '아덴',
    '마게도냐',
    '아가야','로마','안디옥','다소','가이사랴','막달라','벳새다','가버나움','겟세마네','골고다','감람 산',
    '시리아','앗시리아','메대','페르시아','엘람','구스','하윌라','소돔','고모라','아라랏','시날',
    '우르','하란','네겝','길르앗','바산','사해','갈멜','헤르몬','다볼','수르','기드론','실로암',
    '베다니','엠마오','아리마대','고센','비손','기혼','아라비아','길리기아','비시디아','루스드라',
    '더베','드로아','미레','살라미','무라','베니게','앗소',
    '히에라폴리스','골로새','니고볼리','그레데','말타','부드라','시라쿠사','보디올',
    '스바','드단','오빌','엘바란','가데스',
    '르호봇','바알스본','비하히롯','엘림','르비딤','호렙','세일','바란','신 광야',
    '가데스바네아','아르논','헤스본','바산','길보아','이스르엘','므깃도','요르단','브엘세바',
    '라기스','아세가','소고','아둘람','엔게디','맛스바','길갈','보김','미스바','라마','기브아',
    '아벡','에벤에셀','벧산','벧엘','길르갈','가나','나인','수넴','에브라임','므낫세',
    // 개역개정 표기 보강 (v1.10.5)
    '바벨론','앗수르','수리아','다메섹','시내산','호렙산','감람산','밧모','갈라디아',
    '유브라데','브니엘','마므레','도단','딤나','숙곳','라못','기럇아르바',
    // 프레시룩 대조 누락 보강 (v1.11.4)
    '이스라엘','레바논','하맛','미디안','가드','벳세메스','다시스','수산','아시아',
    '에티오피아','야베스','하솔','립나','기럇여아림','그일라','벳호론','아로엘','디르사',
    '시글락','게셀','그랄','게바','아나돗','마하나임','드빌','랍바','욥바','게데스',
    '호르','느보','야셀','리블라','림몬','소바','소알','밧단아람','밀로','게달','루스',
    '보스라','호르마','디본','막게다','힌놈','믹마스','도벳','에드레이','에글론','소라',
    '그발','키프로스','다아낙','메소포타미아','얍복','르홉','소안','벧아웬','야르뭇',
    '에스돌','오브라','아얄론','그술','갈대아','아다롯','막벨라','므리바','하세롯',
    '여시몬','깃딤','브에롯','마레사','깁브돈','기손','나욧','르바임','스발와임','사론',
    '데만','이고니온','욕느암','아드마','스보임','깁롯핫다아와','비스가','메드바','브올',
    '아테네','크레테','밤빌리아','구레네','버가','브루기아','본도','알렉산드리아',
    '게네사렛','벳바게','데가볼리','밀레도','루가오니아','무시아','비두니아','갑바도기아',
    '고라신','아라바','히에라볼리','앗달리아','벧아바라','달마누다','이두래',
    '드라고니디스','아빌레네','이두매','사르밧','디글랏','거라사','베레아',
    // 다른 역본 표기 (유대아=유대, 베다니아=베다니, 이두래아=이두래)
    '유대아','베다니아','이두래아','에스다올','기브롯핫다아와','드라고닛',
    // 다른 역본·족보 표기 (v1.11.9)
    '스페인','리비아','크레타',
    // 한 글자에 가까운 위험은 문맥으로 가려 잡습니다 ('놉'·'아르'는 성경 밖 용례가 드묾)
    '놉','아르','실로'
  ].sort((a, b) => b.length - a.length);

  /* 조사가 붙은 꼴까지 같은 낱말로 봅니다 — '예루살렘에', '애굽에서', '요단을'
     (긴 이름을 앞에 두고 찾으므로 '엘리에셀'은 '엘리에셀'로, '요나단'은 '요나단'으로 먼저 잡힙니다)
     v1.11.19 — '더라'·'였더라'·'였다' 같은 서술 어미도 꼬리로 봅니다. 개역개정 창 2:14
     「…넷째 강은 유브라데더라」·창 4:22 「…누이는 나아마였더라」처럼 이름 뒤에 서술 어미가
     붙으면 지명·인명이 통째로 빗나가 색이 붙지 않던 자리입니다. 사전 전체에서 30절이 바로잡히고
     (루스더라·보아스더라·드보라였다·기럇아르바였는데 …) 다른 곳의 색은 그대로입니다. */
  const TAIL = '에게|에게서|으로서|으로써|으로|에서|부터|까지|이라|이란|이며|이요|이니|이었|이더라|더라|였|이고|' +
               '이나|이여|이오|이시|이에|란|라|며|니|여|요|나|이|가|은|는|을|를|과|와|의|에|도|만|로|아(?![가-힣])|께|께서';
  const TAIL_RE = '(?=(?:' + TAIL + ')|[^가-힣]|$)';

  /* 탈님이 정한 낱말 뒤에 붙는 꼴 — 조사뿐 아니라 '더라'·'였더라' 같은 서술 어미도 붙습니다
     (개역개정 창 2:14 「유브라데더라」·창 4:22 「나아마였더라」에서 사전 규칙이 통째로 빗나가
      색이 바뀌지 않던 자리, v1.11.19). 사전(지명·인명) 규칙의 TAIL 은 그대로 두고
     사용자가 정한 낱말에만 이 넓은 꼬리를 봅니다 — 사용자가 고른 낱말은 그 자리에서
     반드시 칠해져야 하기 때문입니다. */
  const USER_TAIL = TAIL + '|이었|였|이더라|더라|하다|하였다|한다|했다|하니|하여|하고|해서|되|되어|된|' +
                          '된다|되었다|보니|보다|처럼|마다|조차|밖에|이라고|이라는|이라고는';
  const USER_TAIL_RE = '(?=(?:' + USER_TAIL + ')|[^가-힣]|$)';

  /* 낱말 첫머리에서만 지명을 잡습니다 (v1.11.4).
     경계 검사가 없던 동안 '나가사'→'가사', '데오빌로'→'오빌', '하나인'→'나인',
     '엘가나'→'가나'처럼 다른 낱말 안쪽의 지명이 128건 넘게 칠해졌습니다. */
  const placeRe = new RegExp('(?<![가-힣])(' + PLACES.join('|') + ')' + TAIL_RE, 'g');

  /* ---------- 인명 사전 ----------
     말하기 동사가 없는 일반 서술(족보·행적)에서도 사람 이름을 고딕체로 잡습니다.
     색은 본문색 그대로(.c-name{color:inherit}) — 8색 코드의 약속은 건드리지 않습니다.
     '함'(~함과), '단'(곡식 단·제단)처럼 흔한 낱말과 겹치는 이름은 넣지 않았습니다. */
  const NAMES = [
    // 창세기 · 족장
    '아담','하와','가인','아벨','에노스','에녹','노아','셈','야벳','게난','마할랄렐',
    '야렛','므두셀라','라멕','아르박삿','살라','에벨','벨렉','르우','스룩','나홀','데라','하란',
    '니므롯','아브람','아브라함','사래','사라','하갈','이스마엘','이삭','리브가','야곱','에서',
    '라헬','레아','요셉','르우벤','시므온','레위','유다','납달리','아셀','잇사갈','스불론','베냐민','디나','롯',
    // 창세기 족보 · 민족 목록 (야발·씰라처럼 족보에만 나오는 이름까지)
    '야발','씰라','유발','아다','나아마','이랏','므후야엘','므드사엘','두발','두발가인',
    '아람','마대','고멜','마곡','메섹','아스그나스','도갈마','달시스','도다님','미스라임','리밧','하닥',
    // 출애굽 · 사사 · 왕정
    '모세','아론','미리암','여호수아','갈렙','드보라','기드온','삼손','입다','나오미','보아스',
    '한나','사무엘','엘리','사울','다윗','요나단','골리앗','밧세바','나단','솔로몬','르호보암',
    '여로보암','아비야','아사','여호사밧','요람','아하시야','아달랴','요아스','아마샤','웃시야',
    '요담','아하스','히스기야','아몬','요시야','여호아하스','여호야김','시드기야',
    '엘리야','엘리사','아합','이세벨','아히야','예후','하사엘','나아만','게하시',
    // 포로 이후 · 지혜 · 예언
    '에스라','느헤미야','모르드개','에스더','하만','욥','엘리바스','빌닷','소발','엘리후',
    '이사야','예레미야','에스겔','다니엘','호세아','요나','아모스','미가','하박국','스바냐',
    '학개','스가랴','말라기','오바댜','나훔','요엘','스라야','여호야다',
    '아비멜렉','멜기세덱','라반','아브넬','요압','아히도벨','압살롬','사독','아히멜렉','나발',
    '아마사','세바','시므이','스루야','갓',
    // 신약
    '마리아','엘리사벳','사가랴','헤롯','빌라도','가야바','시몬','베드로','안드레','야고보',
    '요한','빌립','나다나엘','바돌로매','마태','도마','맛디아','마르다','나사로','삭개오',
    '니고데모','스데반','바나바','바울','실라','디모데','디도','아굴라','브리스길라','브리스가',
    '아볼로','마가','오네시모','루디아','가이오','그리스보','에바브라','두기고','아리스다고',
    '에라스도','데마','빌레몬','알렉산더','아나니아','삽비라','고넬료','야손','소바더','드로비모',
    '두란노','루포','엘리에셀','엘리멜렉','엘리압','아비아달',
    // 프레시룩 대조 누락 보강 (v1.11.4)
    '느부갓네살','엘르아살','발람','아사랴','이새','아삽','발락','브나야','스마야',
    '고라','힐기야','므라리','시혼','그달리야','하나냐','사반','아하수에로','가이사',
    '예수아','암논','우리야','바아사','벤하닷','살룸','요하난','다리우스','아도니야',
    '바룩','고핫','아비새','느밧','므술람','마아세야','다말','비느하스','스룹바벨',
    '히람','여호람','고레스','마길','나봇','엘가나','이다말','미갈','아비가일',
    '므비보셋','후새','아그립바','베스도','이스보셋','바실래','베가','벨릭스','므나헴',
    '도엑','홉니','안나스','유스도','갈리오','도르가','다비다','소스데네','유두고',
    '디오누시오','다마리','이가봇',
    // 공동번역 표기
    '안드레아',
    '바로','눈','옥',
    // 위 이름 안쪽에서 잡히지 않도록 함께 넣는 이름 (v1.11.9)
    '시스라','아히감','아히만','아히노암','아히요','아히암','아히라','아히에셀','아히사막','아히나답',
    // 족보·명단 인명 보강 (v1.11.9) — 역대상 1~9장·에스라·느헤미야·민수기·룻기 4장 등에서
    // 족보·명단에서 색이 없던 이름 467개 가운데 416개를 인명으로 넣었습니다
    // (나머지는 지명색 48개, 곡식 단위 '에바'·일반 명사 '사막'·'도피성' 3개는 뺌).
    // 짧은 이름 안쪽에서 잡히지 않도록 긴 이름 8개를 함께 넣어 인명 사전은 287 → 711개.
    '세라','헤스론','베레스','셀라','아나','벨라','스바댜','헤벨','아므람','하닷',
    '브리아','나답','르우엘','웃시엘','나손','오벳','여다야','웃시','아마랴','요밥',
    '오홀리바마','시브온','에르','이스할','마흘리','아히둡','하녹','여우스','그나스','로단',
    '디손','에셀','무시','시그리','암미나답','기스','마아가','악굽','미가엘','므라욧',
    '여로함','아다야','하사뱌','맛다니야','욕단','빌하','호리','발루','야민','야긴',
    '베겔','아비후','엘리사마','살몬','시므리','여라므엘','시므아','삼매','바니','임멜',
    '바르실래','우스','수아','바스맛','디산','엘라','갈미','오난','야스엘','구니',
    '예셀','앗실','엘리벨렛','예델','사밧','스알디엘','스가냐','아스리감','엘리아십','야핫',
    '그돌','엘리엘','아비수아','스라히야','다핫','하난','비그왜','하림','야완','라아마',
    '그두라','욕산','미스마','엘론','얄람','나핫','오남','빌한','후삼','삼라',
    '바알하난','하물','시므론','세렛','이스위','말기엘','아스벨','게라','아릇','후심',
    '느무엘','아스리엘','아히마아스','에단','세산','엘르아사','세마','베레갸','여사야','르바야',
    '엘료에내','르아야','북기','에비아삽','웃사','말기야','알레멧','압돈','울람','므립바알',
    '비느아','바스훌','아델','베새','갓미엘','깃델','느고다','다릭','요야립','요야김',
    '히위','메사','브두엘','느바욧','밉삼','여두르','나비스','실바','오말',
    '스보','가담','삼마','밋사','마나핫','아야','이드란','악볼','얄르엘','학기',
    '에리','아렐리','훕빔','실렘','네벡','느다넬','암미훗','아비하일','야숩','수델라',
    '다한','수함','삼무아','소밥','헤만','아비나답','아수바','야일','에브라다','아스훌',
    '여가먀','브다야','하수바','핫두스','느아랴','호다위야','들라야','바세아','여분네','메렛',
    '에스드모아','아마쟈','아사야','므우님','여이엘','심마','잇도','아마새','소배','말룩',
    '암시','여디아엘','야블렛','소멜','아비훗','엘바알','아히요','미글롯','아스마웻','살루',
    '갈랄','달몬','바로스','바핫모압','삿두','아스갓','아도니감','아딘','로드','하딧',
    '시하','박부갸','요야다','아미나답','엘리야김','로도스','삽다','삽드가','아남','르합',
    '납두','가슬루','여부스','아모리','기르가스','알가','아르왓','스말','게델','알모닷',
    '셀렙','하살마웻','예라','하도람','우살','디글라','아비마엘','부스','시므란','므단',
    '이스박','아비다','앗브엘','두마','맛사','게드마','에스반','그란','사아완','아란',
    '딘하바','보스','브닷','아윗','마스레','마드렛','메사합','여뎃','비논','밉살',
    '막디엘','이람','여무엘','오핫','에스본','이스와','요게벳','수알','엘리아삽','다단',
    '아비람','스본','아롯','이에셀','헬렉','스미다','수델','에란','아히람','스부밤',
    '후밤','수에','아비엘','아히노암','달매','학깃','아비달','에글라','이드르암','입할',
    '야비아','엘리아다','스비','오셈','에브랏','스굽','야다','아비술','셀렛','압바임',
    '야르하','앗대','에블랄','헬레스','시스매','레겜','마온','살마','여호야긴','블라댜',
    '블라야','에담','브누엘','헬라','에스돈','레가','옷니엘','므오노대','아사렐','이스바',
    '사노아','몰라다','하살수알','아산','아디엘','시사','브에라','디글랏빌레셀','시아','아히',
    '여호사닥','도아','마핫','바아세야','에드니','기시','압디','세멜','오므리','여레못',
    '에훗','숩빔','사하라임','사삭','삽디','말기수아','에스바알','비돈','멜렉','다레아',
    '여호앗다','보그루','스아랴','우대','여우엘','핫스누아','핫숩','여두둔','야라','빌산',
    '르훔','바아나','삭개','브배','하숨','그비라','스나아','달문','하디다','답바옷',
    '게로스','바돈','르바','하가바','가할','르신','갓삼','박북','하그바','할훌',
    '므히다','하르사','바르고스','시스','느시야','하디바','소대','야알','다르곤','핫딜',
    '보게렛하스바임','델멜라','델하르사','도비야','호바야','학고스','세레뱌','얏두아','여고냐','아소르',
    '아킴','엘리웃','맛단','맛닷','멜기','맛다디아','가이난'
  ].sort((a, b) => b.length - a.length);

  const nameRe = new RegExp('(?<![가-힣])(' + NAMES.join('|') + ')' + TAIL_RE, 'g');
  /* 낱말 하나가 사람 이름인가 — render.js 의 화자 전환 판정이 함께 씁니다 (v1.11.23).
     '롯이 간청하매'처럼 한 글자 이름이 주어인 서사를 알아보려면 이름 표가 필요합니다. */
  const NAME_SET = (typeof Set === 'function') ? new Set(NAMES) : null;
  function isName(w) { return !!(NAME_SET && w && NAME_SET.has(String(w))); }

  /* ---------- 동형어 규칙 (v1.11.4) ----------
     같은 글자라도 이 자리에서는 이름이 아닙니다. next/prev 는 잡힌 낱말 바로 뒤/앞 글자열입니다. */
  const SKIP = {
    '바란': { next: /^\s*(것|바|대로|즉)/ },      // '바라다'의 활용 — '바란 것이', '바란 대로'
    '아가야': { next: /^(\s*,|\s*\.|\s*너는|\s*너희)/ },  // 부름말 '아기야' — 눅 1:76 '아가야, 너는'
    '유대': { prev: /혼인의\s*$/ },               // '혼인의 유대'(인연) — 대하 18:1
    '셈': { next: /^으로/ },                     // '셈으로'(계산) — 시 22:30
    '수산': { next: /^나/ },                     // 사람 이름 '수산나' — 눅 8:3
    '갓': { next: /^\s*태어/ },                    // 부사 '갓' — 출 1:22
    '사반': { next: /^도\s*새김질/, prev: /토끼와\s*$/ },  // 짐승 '사반' — 레 11:5 · 신 14:7
    '베가': { prev: /(한|굵은)\s*$/ },              // 무게 단위 '베가'·'베가' — 출 38:26 · 렘 48:37
    '마르다': { next: /^가도/ },                    // 동사 '마르다가도' — 전 1:7
    '아르': { next: /^니/ },                       // 사람 이름 '아르니' — 눅 3:33
    // v1.11.9 — 족보 인명을 넣으면서 일반 명사와 겹치는 자리를 가려 냅니다
    '하물': { next: /^며/ },                       // '하물며' — 삼하 4:11
    '게라': { next: /^를/, prev: /(이십|스무|십)\s*$/ },   // 무게 단위 '게라' — 출 30:13
    '에셀': { next: /^\s*(나무|바위)/ },              // '에셀 나무'·'에셀 바위' — 창 21:33 · 삼상 20:19
  };
  /* 한 글자·흔한 낱말이라 이 자리에만 이름으로 봅니다 */
  const ONLY = {
    '바로': { next: /^(\s*왕|가|를|의|에게|에게서|께서|께|와|과|도|는)/ },
    /* '살라'는 대부분 '불에 살라 바치다'의 동사 — 이름은 조사·쉼표가 붙은 자리에만 */
    '살라': { next: /^(를|가|의|에게|와|과|,)/ },
    /* '엘리에셀·엘리에젤' 같은 이름 안의 '엘리'를 잡지 않도록 '에' 하나만 붙은 꼴은 뺍니다 */
    '엘리': { next: /^(에게서|에게|가|를|의|는|도|와|과|께서|,|\s)/ },
    /* '실로'는 지명일 때만 — '실로 꼰'(실) · '실로'(참으로)와 갈라 잡습니다 */
    '실로': { next: /^(에서|에게|에|의|로|까지|부터|와|과|\s*(?:사람|성읍|성막))/ },
    /* '에서'(에서)는 조사 '에서'와 글자가 같아, 사람 이름으로 쓰이는 꼴만 잡습니다.
       (원어 표기본은 낱말 사이에 토큰이 끼어 '곳 에서'처럼 조사가 홀로 서 보입니다) */
    '에서': { next: /^(의|에게|에게서|에게는|에게도|가(?![가-힣])|를(?![가-힣])|라(?!도)|라고|이다|이었다)/ },
    '눈': { next: /^의\s*(아들|손자)/ },
    /* '셀라'는 시편의 쉬는 표시와 글자가 같아, 조사·쉼표가 붙은 이름 자리에만 잡습니다 */
    '셀라': { next: /^(를|가|의|에게서|에게|께서|와|과|는|이|을|이며|이요|,)/ },
    '옥': { prev: /(왕|바산)\s*$/ }
  };
  function skipHit(word, raw, s, e) {
    const sk = SKIP[word];
    if (sk) {
      if (sk.next && sk.next.test(raw.slice(e, e + 10))) return true;
      if (sk.prev && sk.prev.test(raw.slice(Math.max(0, s - 8), s))) return true;
    }
    const on = ONLY[word];
    if (on) {
      const ok = (on.next && on.next.test(raw.slice(e, e + 10))) ||
                 (on.prev && on.prev.test(raw.slice(Math.max(0, s - 8), s)));
      if (!ok) return true;
    }
    return false;
  }

  const RULES = [
    // 예수님 (호칭 포함)
    /* '예수아'(스 2장·느 7장 등 15회)는 사람 이름이라 '예수'로 잡지 않습니다 (v1.11.9) */
    { cls: 'c-jesus', re: /(예수 그리스도|예수께서|예수님|예수(?!아)|그리스도|메시아|인자(?!하)|하나님의 아들|다윗의 자손|주 예수|나사렛 예수)/g },
    // 성령님
    { cls: 'c-spirit', re: /(성령님|성령|하나님의 영|주님의 영|보혜사|진리의 영)/g },
    // 하나님
    { cls: 'c-god', re: /(주 하나님|하나님|하느님|여호와|전능하신 하나님|전능자|만군의 주|지극히 높으신 분|지극히 높으신|주님|주께서)/g }
  ];

  /* ---------- 나이 · 기간 (v1.11.14) ----------
     '칠 년이 지나서 야곱이 … 말하였다'처럼 수사+단위가 화자 규칙에 먼저 걸리면
     '년'이 화자(파랑)로 칠해지고 기간색이 통째로 빠집니다. 수사는 사람 이름·화자와
     겹칠 수 없으니, 나이·기간은 다른 어떤 표시보다 먼저 칩니다. */
  const NUM_RULES = [
    // 나이 — 붙여 쓴 꼴 (백서른 살에 · 구백삼십 세에)
    {
      cls: 'c-age',
      re: /(?<![가-힣])([가-힣]{1,7}|\d[\d,.]{0,7})(살|세)(?=[이가을에쯤도라를부터]|[\s,.)·]|$)/g,
      test: (m, g) => isAgeNumeral(g[1], g[2])
    },
    // 나이 — 띄어 쓴 꼴 (백서른 살에 · 일백삼십 세에)
    {
      cls: 'c-age',
      re: /(?<![가-힣])([가-힣]{1,7}|\d[\d,.]{0,7})\s(살|세)(?=[이가을에쯤도라를부터]|[\s,.)·]|$)/g,
      test: (m, g) => isAgeNumeral(g[1], g[2])
    },
    // 기간 — 붙여 쓴 꼴 (사십일 · 이레 · 엿새)
    {
      cls: 'c-dur',
      re: /(?<![가-힣])([가-힣]{1,7}|\d[\d,.]{0,7})(년|개월|주일|시간|세대|이레|사흘|나흘|닷새|엿새|이틀|하루|열흘|보름|달(?!란|걀))(?=[\s,.)가-힣·]|$)/g,
      test: (m, g) => isDurNumeral(g[1])
    },
    // 기간 — 띄어 쓴 꼴 (팔백 년을 · 삼백육십오 년을 · 일 주일)
    {
      cls: 'c-dur',
      re: /(?<![가-힣])([가-힣]{1,7}|\d[\d,.]{0,7})\s(년|개월|주일|시간|세대|달(?!란|걀))(?=[\s,.)가-힣·]|$)/g,
      test: (m, g) => isDurNumeral(g[1])
    },
    // 기간 — 띄어 쓴 '일'(사십 일 · 삼 일)
    {
      cls: 'c-dur',
      re: /(?<![가-힣])([가-힣]{1,7}|\d[\d,.]{0,7})\s(일)(?=\s*(?:동안|만|후|뒤|째|이나|이|을|에|,|\.|$))/g,
      test: (m, g) => isNumeral(g[1])
    }
  ];

  /* ---------- 규격·수량 자동 규칙 (v1.11.21) ----------
     성경에만 쓰는 측정 단위를 주황색(.c-qty)으로 칩니다.
     · 단위 자체로 뜻이 분명한 것(규빗·세겔·달란트…)은 수사가 없어도 칩니다.
     · 사람 이름·일상 낱말과 글자가 겹치는 것(에바·고르·밧·힌·록·게라·베가·마리)은
       앞에 숫자·수관형사가 붙은 꼴만 칩니다 — '베가'(이스라엘 왕)·'게라'(사람 이름)를
       이름으로 칠할 자리를 빼앗지 않기 위해서입니다.
     · '명'·'개'·'자'처럼 일상에서 다른 뜻으로 쓰기 쉬운 단음절은 넣지 않았습니다.
     수사·숫자가 붙으면 그 숫자까지 한 덩어리로 주황이 됩니다('삼백 규빗'). */
  const QTY_NUM = '([일이삼사오육칠팔구십백천만억]{1,6}|\\d[\\d,.]{0,7}|한|두|세|네|다섯|여섯|일곱|여덟|아홉|열|스물|서른|마흔|쉰|예순|일흔|여든|아흔|몇|여러|반)';
  const QTY_TAIL = '(?=(?:' + TAIL + '|씩|쯤)|[^가-힣]|$)';
  /* 단위 자체로 분명한 것 — 수사가 붙어도, 홀로 있어도 칩니다 */
  const QTY_UNITS = '규빗|뼘|달란트|세겔|드라크마|데나리온|앗사리온|고드란트|렙돈|호멜|레텍|스아|오멜|므나|에바';
  /* 사람 이름·일상 낱말과 겹치는 것 — 앞에 수사·숫자가 띄어 쓴 꼴로 있어야 칩니다.
     붙여 쓴 꼴까지 보면 '사마리아'를 '사'+'마리'로, 사람 이름 '사밧'을 '사'+'밧'으로
     잘못 칠합니다(표준새번역 전권 주황 924곳 중 58곳이 그랬습니다).
     '자'는 표준새번역이 규빗을 적는 말이라 숫자·수사가 붙은 꼴만 봅니다(전권 58곳이
     모두 성막·성전·성읍의 길이였습니다). */
  const QTY_AFTER_NUM = '고르|밧|힌|록|게라|베가|마리|자';
  /* '이 자'(이 사람)는 수량이 아닙니다 — 숫자 '이'와 헷갈리는 자리만 가려 냅니다 */
  const QTY_SKIP = /^이\s+자$/;
  const qtyRe = new RegExp('(?<![가-힣])(?:' + QTY_NUM + '\\s*)?(' + QTY_UNITS + ')(?:\\s반)?' + QTY_TAIL, 'g');
  const qtyNumRe = new RegExp('(?<![가-힣])' + QTY_NUM + '\\s+(' + QTY_AFTER_NUM + ')' + QTY_TAIL, 'g');

  /* 말하기 동사 꼴 — 앞에 (동사 전체가) 낱말 첫머리로 올 때만 봅니다.
     '순전하고'·'온전하게'·'저물어'처럼 다른 낱말 속의 '전하·물어'를 말하기 동사로
     잘못 잡던 것을 막습니다 (v1.10.5). */
  const VERB = '(?<![가-힣])(말하였|말했|말하|물었|물어|대답하|대답했|이르되|이르렀|이르시|외치|부르짖|여쭈|엄하|명하|명령하|일렀|전하|가르치|대답|말씀하|가로되|가라사대|일러)';
  const SPEECH = new RegExp('([가-힣\u4e00-\u9fff]{1,10})(이|가|께서)\\s+([^"\'.!?]{0,45}?)' + VERB, 'g');
  /* '천사는 … 말하였다'처럼 주제 조사(은/는)를 쓴 화자 (v1.11.6) */
  const SPEECH_TOPIC = new RegExp('([가-힣\u4e00-\u9fff]{2,10})(은|는)\\s+([^"\'.!?]{0,45}?)' + VERB, 'g');
  const TOPIC_STOP = /^(것|이것|그것|저것|무엇|모든|오직|이에|그러나|그러므로|그런즉|이때|그때|이날|그날|오늘|내일|저녁|아침|말|말씀|이같|누구|어느|만일|진실로|무릇)$/;
  /* '여자에게는'·'남자에게는'처럼 여격·부사격에 주제 조사가 붙은 꼴은 주어가 아닙니다 */
  const TOPIC_OBJ = /(에게|께|더러|한테|에|로|으로|에서|부터|까지|처럼|보다)$/;
  /* '말하는·가르치는'처럼 동사 꼴이 주제 조사와 붙어 주어처럼 보이는 자리를 가립니다 (v1.11.14) */
  const TOPIC_VERB = /(하|치|되)$/;
  const TOPIC_SPEECHWORD = /^(말하|말씀하|이르|대답하|가르치|물어|물었|외치|부르짖|여쭈|명하|전하|일러|일렀|묻)/;
  /* '함께'의 '께'는 여격 조사가 아닙니다 — '함'(Ham)이 듣는 대상이 되던 것을 막습니다 (v1.11.4) */
  const DATIVE = new RegExp('([가-힣\u4e00-\u9fff]{1,10})(에게서|에게|더러|(?<!함)께(?!서))\\s*[^"\'.!?]{0,30}?' + VERB, 'g');

  /* ---------- 천사 (금색 · v1.11.6) ----------
     천사·천사 이름·천사 같은 존재(그룹·스랍)와 '여호와의 사자'·'하나님의 사자'·
     '주의 사자'를 금색으로 칩니다. '사자' 단독은 맹수(유다의 사자)·사신과 글자가
     같고, '그룹'은 지명(스 2:59)·무리와 같아 뒤 조사를 보고 가려 잡습니다.
     화자·청자 자리에서도 금색이 파랑·하늘보다 먼저입니다. */
  const ANGEL = new RegExp('(?<![가-힣])(' +
    '천사들|천사장|천사|天使들|天使|' +
    '(?:여호와|하나님|주님|주|耶和華|主)의\\s?(?:천사|天使|사자|使者)|' +
    '가브리엘|미가엘|그룹들|그룹|스랍' +
    ')' + TAIL_RE, 'g');
  const ANGEL_EN = /\b(angel|angels|archangel|archangels|Gabriel|Michael|cherub|cherubs|cherubim|cherubims|seraph|seraphs|seraphim)\b/gi;
  const ANGEL_ONLY = { '그룹': /^(들|을|이|은|는|의|사이|위|아래|앞|두|하나|둘|날개|얼굴)/ };
  const ANGEL_SUBJ = /^(천사|천사들|천사장|天使|天使들|使者|가브리엘|미가엘|그룹|스랍)$/;

  /* 수사 단위(년·살·세…)는 주어가 아닙니다 — '칠 년이 지나서 야곱이 … 말하였다'에서
     '년'이 화자로 칠해지던 자리를 막습니다 (v1.11.14) */
  const COUNTER_SUBJ = /^(년|살|세|달|일|명|번|개|마리|그루|째|가지)$/;

  const DIVINE = /^(하나님|하느님|주님|여호와|예수|그리스도|예수님|성령|성령님|주|만군의 주|나|우리|너|당신|그|그들|그분)$/;

  const NUMERAL_CHARS = /^[일이삼사오육칠팔구십백천만억한두세네다섯여섯일곱여덟아홉열스물서른마흔쉰예순일흔여든아흔몇여러]+$/;
  const DIGITS = /^[\d][\d,.]*$/;
  function isNumeral(prefix) {
    if (!prefix) return false;
    const core = prefix.trim();
    if (DIGITS.test(core)) return true;              // 아라비아 숫자 (130세 · 800년)
    return !!core && NUMERAL_CHARS.test(core);
  }
  /* 나이 앞 숫자 (v1.11.14) — '백서른 살'·'구백삼십 세'·'일백삼십 세에'
     '세'는 '이 세 가지'·'몇 세기'처럼 셈·연대와 글자가 겹쳐, 두 글자 이상 수사일 때만 나이로 봅니다. */
  function isAgeNumeral(prefix, unit) {
    const core = (prefix || '').trim();
    if (!core || !isNumeral(core)) return false;
    if (unit === '세' && !DIGITS.test(core) && core.length < 2) return false;
    return true;
  }
  /* 기간 앞 숫자 — '이 세대'·'이 달'처럼 수사가 아닌 지시어를 가려 냅니다 (v1.11.14) */
  function isDurNumeral(prefix) {
    const core = (prefix || '').trim();
    if (!core || !isNumeral(core)) return false;
    if (!DIGITS.test(core) && core.length === 1 && /^(이|그|저)$/.test(core)) return false;
    return true;
  }

  /* ---------- 탈님이 직접 정한 단어 사전 (v1.11.14 → v1.11.15) ----------
     관리자 모드에서 넣은 단어는 규칙(사전·색)보다 먼저, 가장 세게 칩니다.
     'plain' 은 색·고딕을 걷어 내라는 뜻입니다(규칙이 잘못 칠한 자리 되돌리기).
     v1.11.15 — 단어마다 장·절(ref)을 붙일 수 있습니다.
       · map   성경 전체에 적용하는 단어 (v1.11.14 형식 그대로 — 하위 호환)
       · refs  [{ w, c, b, ch, v? }] 그 책·장(·절)에서만 적용/해제
     범위가 좁은 것부터 칩니다 — 그 절 → 그 장 → 성경 전체. */
  /* v1.11.23 — 규칙마다 글꼴(fonts: 낱말→'gothic'|'serif', refs[].f)을 함께 받습니다.
     사용자가 색상 화면에서 고른 글꼴은 규칙·부모 색보다 언제나 먼저입니다. */
  const USER = { map: null, refs: null, fonts: null, gsel: null, vers: null, chaps: null, cache: null };
  const dictFont = (f) => (f === 'gothic' || f === 'serif') ? f : '';

  function escRe(w) { return String(w).replace(/[.*+?^${}()|[\]\\]/g, '\\$&'); }
  function pad2(b) { return String(b == null ? '' : b).padStart(2, '0'); }
  function refKey(b, ch, v) { return pad2(b) + '|' + Number(ch) + '|' + Number(v); }
  function chapKey(b, ch) { return pad2(b) + '|' + Number(ch); }

  /* 여러 낱말을 이은 구절(공백·문장부호가 들어간 것)은 낱말 사전과 다르게 봅니다 (v1.11.17)
     — 조사를 떼거나 '들'을 붙이지 않고, 사용자가 고른 글자 그대로 찾습니다. */
  function isPhraseWord(w) { return /[\s\u00b7]/.test(w) || String(w).length > 14; }

  /* 낱말 하나의 찾기 규칙 — 낱말 첫머리와 뒤에 붙는 꼬리(USER_TAIL)까지 봅니다 */
  function altSrc(w) {
    const s = String(w);
    const head = /^[가-힣]/.test(s) ? '(?<![가-힣])' : '';
    const tail = isPhraseWord(s) ? '' : ('(?:들)?' + USER_TAIL_RE);
    return head + escRe(s) + tail;
  }

  /* 단어 묶음 하나를 정규식 + 분류표로 만듭니다 (긴 단어가 이깁니다)
     '제자'처럼 복사 접사가 붙는 낱말도 잡히도록 낱말 뒤 '들' 하나까지 같이 봅니다
     (색은 붙기 전 낱말까지만 칠하고 '들'은 글자 그대로 둠)
     v1.11.17 — 선택 범위 구절(공백 포함)도 같은 묶음에 넣습니다. 구절은 그대로 찾고,
     낱말마다 다른 꼬리 규칙을 쓰기 위해 대안을 각각 포획군으로 감싸 어느 것이 맞았는지 봅니다. */
  function buildSel(list) {
    const sel = { re: null, words: [], cls: Object.create(null), one: Object.create(null), ent: Object.create(null), occ: null };
    const items = [];
    const seenW = Object.create(null);
    for (const e of (list || [])) {
      if (!e || !e.w) continue;
      if (!seenW[e.w]) { seenW[e.w] = 1; items.push({ w: e.w }); }
      /* v1.11.24 — 「이 단어만」: o(그 절 안에서 몇 번째로 나온 그 말인지, 0부터)가 있으면
         그 한 곳에만 칩니다. 같은 낱말에 여러 곳이 정해질 수 있어 목록으로 모읍니다. */
      if (e.o !== undefined && e.o !== null && e.o !== '' && !isNaN(Number(e.o))) {
        sel.occ = sel.occ || Object.create(null);
        (sel.occ[e.w] = sel.occ[e.w] || []).push({ o: Number(e.o), cls: e.cls, f: dictFont(e.f) });
      } else {
        sel.cls[e.w] = e.cls;
        sel.ent[e.w] = { cls: e.cls, f: dictFont(e.f) };
      }
    }
    if (!items.length) return sel;
    items.sort((a, b) => b.w.length - a.w.length);
    const alts = items.map(e => altSrc(e.w));
    try {
      sel.re = new RegExp(alts.map(a => '(' + a + ')').join('|'), 'g');
    } catch (e) { sel.re = null; }
    sel.words = items.map(e => e.w);
    return sel;
  }

  function setDict(map, refs, fonts) {
    USER.map = (map && typeof map === 'object') ? map : null;
    USER.refs = Array.isArray(refs) ? refs : [];
    USER.fonts = (fonts && typeof fonts === 'object') ? fonts : null;
    USER.vers = Object.create(null);
    USER.chaps = Object.create(null);
    USER.cache = Object.create(null);
    USER.gsel = null;
    const glob = [];
    for (const w of Object.keys(USER.map || {})) {
      const cls = USER.map[w];
      if (!w || typeof cls !== 'string' || !cls) continue;
      glob.push({ w: w, cls: cls, f: USER.fonts ? dictFont(USER.fonts[w]) : '' });
    }
    for (const r of USER.refs) {
      if (!r || !r.w || !r.c || !r.b || !r.ch) continue;
      const e = { w: String(r.w), cls: String(r.c), f: dictFont(r.f) };
      if (r.o !== undefined && r.o !== null && r.o !== '') e.o = Number(r.o);   // 이 단어만 (v1.11.24)
      if (r.a) { glob.push(e); continue; }          // 성경 전체 + 장·절은 참고 기록
      const box = r.v ? USER.vers : USER.chaps;
      const k = r.v ? refKey(r.b, r.ch, r.v) : chapKey(r.b, r.ch);
      (box[k] = box[k] || []).push(e);
    }
    USER.gsel = buildSel(glob);
  }

  /* 그 책·장·절에 정한 묶음 (없으면 빈 묶음 — 한 번 만들어 두고 다시 씁니다) */
  function scopeSel(kind, key) {
    const ck = kind + ':' + key;
    let c = USER.cache[ck];
    if (c) return c;
    c = buildSel((kind === 'v' ? USER.vers : USER.chaps)[key] || []);
    USER.cache[ck] = c;
    return c;
  }

  /* 한 범위의 사용자 단어·구절을 칠합니다 — 이미 칠한 자리(더 좁은 범위)는 건드리지 않습니다
     (1) 넓은 것(긴 단어·구절)부터 한 번 다 칠하고
     (2) 그 다음 이미 칠한 자리 안쪽을 더 좁은 사용자 낱말로 한 번 더 훑어 갈라 넣습니다 (v1.11.19)
         — 한 번 훑기만 하면 긴 구절을 먼저 찾은 뒤 그 안의 짧은 낱말 자리를 다시 보지 못해,
           긴 구절 규칙이 짧은 낱말 규칙을 통째로 덮어 버렸습니다. */

  /* 호칭 색을 '구절·문장'에 칠했는가 (v1.11.22)
     하나님·예수님·성령님·천사 색으로 여러 낱말(공백 포함)이나 문장을 드래그해 칠한 자리는
     호칭이 아니라 그분의 '말씀'이므로, 본문 글꼴(명조)·본문 굵기를 지키도록 c-speech 를 함께 붙입니다.
     낱말 하나짜리 호칭(「여호와」·「하나님」)은 그대로 고딕입니다. */
  const SPEECHY = { 'c-god': 1, 'c-jesus': 1, 'c-spirit': 1, 'c-angel': 1 };
  /* v1.11.23 — 사용자가 색상 화면에서 고른 글꼴(고딕·명조)은 .c-force-* 로 가장 세게 붙입니다.
     부모 대화 블록(.dq.dw·.dq.jw·.dq.aw)의 글꼴·색, 규칙의 자동 글꼴, 읽기 설정의 삼위 호칭
     글꼴보다 먼저입니다 — 사용자가 직접 고른 자리는 그대로 나와야 하기 때문입니다. */
  function markCls(w, cls, font) {
    if (cls === 'plain') return '__plain';
    let out = (SPEECHY[cls] && /\s/.test(String(w || ''))) ? cls + ' c-speech' : cls;
    const f = dictFont(font);
    if (f === 'gothic') out += ' c-force-gothic';
    else if (f === 'serif') out += ' c-force-serif';
    return out;
  }

  /* 절 하나(토막 하나)의 사용자 낱말·구절을 칩니다.
     counts — 「이 단어만」(v1.11.24)을 셀 때 쓰는, 같은 절의 앞선 토막이 이미 센 수.
       말씀 블록이 여러 토막(.dq·서사)으로 갈려도 «절 안에서 몇 번째»가 이어지도록
       낱말별로 이번 토막에 나온 자리 수를 더해 둡니다. */
  function userMarks(raw, sel, marks, counts) {
    if (!sel || !sel.re) return;
    const base = counts || null;
    const starts = Object.create(null);      // 이번 토막의 낱말별 등장 자리(이 순서가 곧 번호)
    const startsOf = (w) => {
      if (starts[w]) return starts[w];
      const re = sel.one[w] || (sel.one[w] = new RegExp(altSrc(w), 'g'));
      const out = [];
      re.lastIndex = 0;
      let mm;
      while ((mm = re.exec(raw))) { out.push(mm.index); if (!mm[0].length) re.lastIndex++; }
      starts[w] = out;
      return out;
    };
    /* 그 자리가 절 안에서 몇 번째인가 (counts 가 없으면 -1 — 번호를 셀 수 없음) */
    const occOf = (w, at) => {
      if (!base) return -1;
      const arr = startsOf(w);
      const k = arr.indexOf(at);
      if (k < 0) return -1;
      return k + (base[w] || 0);
    };
    /* 낱말 하나의 지금 색 — 「이 단어만」이 그 자리에 있으면 그것이 이깁니다 */
    const entAt = (w, at) => {
      let ent = sel.ent[w] || null;
      if (sel.occ && sel.occ[w]) {
        const k = occOf(w, at);
        if (k >= 0) {
          const hit = sel.occ[w].filter(x => x.o === k)[0];
          if (hit) ent = hit;
        }
      }
      return ent;
    };
    sel.re.lastIndex = 0;
    let mu;
    while ((mu = sel.re.exec(raw))) {
      let gi = 1;
      while (gi < mu.length && mu[gi] === undefined) gi++;
      const w = sel.words[gi - 1];
      if (w === undefined) continue;
      const ent = entAt(w, mu.index);
      if (!ent || !ent.cls) continue;
      const s = mu.index, e = s + w.length;
      if (s === e) continue;
      if (overlaps(marks, s, e)) continue;
      marks.push({ s, e, cls: markCls(w, ent.cls, ent.f) });
    }
    /* 이번 토막에 나온 수를 더해 둡니다 — 다음 토막이 이어서 셉니다 */
    if (base && sel.occ) {
      for (const w in sel.occ) base[w] = (base[w] || 0) + startsOf(w).length;
    }
    /* 두 번째 훑기 — 이미 칠한 넓은 자리 안쪽의 더 좁은 낱말.
       안쪽 낱말을 모은 뒤, 넓은 표시를 그 좌우로 갈라 끼워 넣어 표시가 서로 겹치지 않게 합니다.
       (낱말 수가 적으면 훑지 않고, 낱말별 규칙은 한 번 만들어 둡니다 — 사전이 커져도 느려지지 않게) */
    if (sel.words.length < 2) return;
    const wide = marks.slice();
    const inner = [];
    for (const m of wide) {
      const span = m.e - m.s;
      for (const w of sel.words) {
        if (w.length >= span) continue;
        const hasOcc = !!(sel.occ && sel.occ[w]);
        const ent2 = sel.ent[w];
        if ((!ent2 || !ent2.cls) && !hasOcc) continue;
        const re = sel.one[w] || (sel.one[w] = new RegExp(altSrc(w), 'g'));
        re.lastIndex = m.s;
        let mm;
        while ((mm = re.exec(raw))) {
          const s = mm.index, e = s + w.length;
          if (s >= m.e) break;
          if (e > m.e) continue;                       // 자리 밖으로 걸치면 보지 않습니다
          const ent3 = entAt(w, s);
          if (!ent3 || !ent3.cls) continue;
          const cls = markCls(w, ent3.cls, ent3.f);
          if (cls === m.cls) continue;
          if (overlapsExcept(marks, s, e, m)) continue;   // 지금 갈라 넣을 넓은 표시 자신은 빼고
          if (inner.some(x => s < x.e && e > x.s)) continue;
          inner.push({ s: s, e: e, cls: cls, box: m });
        }
      }
    }
    for (const m of wide) {
      const list = inner.filter(c => c.box === m).sort((a, b) => a.s - b.s);
      if (!list.length) continue;
      const parts = [];
      let pos = m.s;
      for (const c of list) {
        if (c.s < pos) continue;                      // 앞 낱말과 겹치면 버립니다
        if (c.s > pos) parts.push({ s: pos, e: c.s, cls: m.cls });
        parts.push({ s: c.s, e: c.e, cls: c.cls });
        pos = c.e;
      }
      if (pos < m.e) parts.push({ s: pos, e: m.e, cls: m.cls });
      const i = marks.indexOf(m);
      if (i >= 0) marks.splice(i, 1, ...parts);
    }
  }

  /* 낱말 하나의 지금 색 분류 (절 정보 시트의 '단어 색' 탭이 씁니다)
     scope({b, ch, v})를 넘기면 그 자리에서만 정한 규칙까지 반영됩니다.
     v1.11.22 — 문장에 칠한 호칭은 span 에 c-speech 가 함께 붙으므로 분류만 돌려줍니다. */
  function classify(word, scope) {
    const w = String(word || '');
    if (!w) return '';
    const html = colorize(w, scope ? { scope: scope } : {});
    const m = /<span class="([^"]*)">/.exec(html);
    return m ? m[1].split(' ')[0] : '';
  }

  function esc(s) {
    return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  }

  function overlaps(marks, s, e) {
    for (let i = 0; i < marks.length; i++) {
      const m = marks[i];
      if (s < m.e && e > m.s) return true;
    }
    return false;
  }
  /* 한 표시(skip)는 빼고 겹치는지 — 넓은 표시 안쪽에 좁은 낱말을 끼울 때 씁니다 */
  function overlapsExcept(marks, s, e, skip) {
    for (let i = 0; i < marks.length; i++) {
      const m = marks[i];
      if (m === skip) continue;
      if (s < m.e && e > m.s) return true;
    }
    return false;
  }

  /**
   * @param {string} raw  본문(각주 토큰·따옴표 포함하지 않는 순수 텍스트)
   * @param {{mode?:string}} opts
   */
  function colorize(raw, opts) {
    opts = opts || {};
    // span 은 어느 모드에서나 만들고, 색은 CSS(html[data-mode])가 돌립니다
    if (!raw) return '';

    const marks = [];
    let m;

    // 0) 탈님이 정한 단어 — 규칙보다 먼저, 가장 세게. 범위가 좁은 곳부터 (v1.11.15)
    if (USER.vers || USER.chaps) {
      const sc = opts.scope;
      if (sc && sc.b && sc.ch) {
        const vk = sc.v ? refKey(sc.b, sc.ch, sc.v) : '';
        const ck = chapKey(sc.b, sc.ch);
        if (vk && USER.vers[vk]) userMarks(raw, scopeSel('v', vk), marks, opts.occBase || null);
        if (USER.chaps[ck]) userMarks(raw, scopeSel('c', ck), marks);
      }
      userMarks(raw, USER.gsel, marks);
    }

    // 1) 나이·기간 — 수사+단위는 다른 표시와 겹치지 않으므로 가장 먼저 칩니다 (v1.11.14)
    for (const rule of NUM_RULES) {
      rule.re.lastIndex = 0;
      while ((m = rule.re.exec(raw))) {
        const s = m.index, e = s + m[0].length;
        if (rule.test && !rule.test(m[0], m)) continue;
        if (overlaps(marks, s, e)) continue;
        marks.push({ s, e, cls: rule.cls });
      }
    }

    // 1) 규격·수량 — 성경 전용 측정 단위 (v1.11.21)
    for (const re of [qtyRe, qtyNumRe]) {
      re.lastIndex = 0;
      while ((m = re.exec(raw))) {
        const s = m.index, e = s + m[0].length;
        if (QTY_SKIP.test(m[0])) continue;
        if (overlaps(marks, s, e)) continue;
        marks.push({ s, e, cls: 'c-qty' });
      }
    }

    // 1) 천사 — 화자·청자 자리보다 먼저 잡습니다 (파랑·하늘보다 금색이 먼저, v1.11.6)
    ANGEL.lastIndex = 0;
    while ((m = ANGEL.exec(raw))) {
      const word = m[1];
      const s = m.index, e = s + word.length;
      if (ANGEL_ONLY[word] && !ANGEL_ONLY[word].test(raw.slice(e, e + 8))) continue;
      if (!overlaps(marks, s, e)) marks.push({ s, e, cls: 'c-angel' });
    }
    ANGEL_EN.lastIndex = 0;
    while ((m = ANGEL_EN.exec(raw))) {
      const s = m.index, e = s + m[0].length;
      if (!overlaps(marks, s, e)) marks.push({ s, e, cls: 'c-angel' });
    }

    // 1) 화자 · 청자
    DATIVE.lastIndex = 0;
    while ((m = DATIVE.exec(raw))) {
      const name = m[1];
      if (DIVINE.test(name)) continue;
      const s = m.index, e = m.index + name.length;
      if (!overlaps(marks, s, e)) marks.push({ s, e, cls: 'c-listener' });
    }
    SPEECH.lastIndex = 0;
    while ((m = SPEECH.exec(raw))) {
      const name = m[1];
      if (DIVINE.test(name)) continue;
      if (COUNTER_SUBJ.test(name)) continue;    // '칠 년이 … 말하였다' — 수사 단위
      if (ANGEL_SUBJ.test(name)) continue;      // 천사는 금색으로 먼저 칠해 두었습니다
      const s = m.index, e = m.index + name.length;
      if (!overlaps(marks, s, e)) marks.push({ s, e, cls: 'c-speaker' });
    }
    /* '천사는 … 말하였다' — 주제 조사 화자 */
    SPEECH_TOPIC.lastIndex = 0;
    while ((m = SPEECH_TOPIC.exec(raw))) {
      const name = m[1];
      if (DIVINE.test(name)) continue;
      if (TOPIC_STOP.test(name)) continue;
      if (TOPIC_OBJ.test(name)) continue;
      if (TOPIC_VERB.test(name) || TOPIC_SPEECHWORD.test(name)) continue;   // '말하는 사람은' (v1.11.14)
      if (COUNTER_SUBJ.test(name)) continue;                                  // '칠 년이' 같은 수사 단위
      if (ANGEL_SUBJ.test(name)) continue;
      const s = m.index, e = m.index + name.length;
      if (!overlaps(marks, s, e)) marks.push({ s, e, cls: 'c-speaker' });
    }

    // 2) 어휘 규칙
    for (const rule of RULES) {
      rule.re.lastIndex = 0;
      while ((m = rule.re.exec(raw))) {
        const text = m[0];
        const s = m.index, e = s + text.length;
        if (rule.test && !rule.test(text, m)) continue;
        if (overlaps(marks, s, e)) continue;
        marks.push({ s, e, cls: rule.cls });
      }
    }
    // 3) 지명
    placeRe.lastIndex = 0;
    while ((m = placeRe.exec(raw))) {
      const s = m.index, e = s + m[0].length;
      if (overlaps(marks, s, e)) continue;
      if (skipHit(m[0], raw, s, e)) continue;
      marks.push({ s, e, cls: 'c-place' });
    }
    // 4) 인명 — 하나님·예수·성령·화자·청자·지명으로 이미 잡힌 자리는 건드리지 않습니다
    nameRe.lastIndex = 0;
    while ((m = nameRe.exec(raw))) {
      const s = m.index, e = s + m[0].length;
      if (overlaps(marks, s, e)) continue;
      if (skipHit(m[0], raw, s, e)) continue;
      marks.push({ s, e, cls: 'c-name' });
    }

    /* 색칠 전에 떼어 둔 원어·각주 토큰을 제자리에 되붙입니다 (opts.tokens).
       색 span 을 닫은 뒤(낱말 끝) / 열기 전(낱말 앞) 자리에 놓아 span 을 가르지 않습니다. */
    const toks = (opts.tokens || []).slice().sort((a, b) => a.at - b.at);
    if (!marks.length && !toks.length) return esc(raw);

    marks.sort((a, b) => a.s - b.s || (b.e - b.s) - (a.e - a.s));
    let out = '', pos = 0, ti = 0;
    function flush(upto, withEnd) {
      while (ti < toks.length && (toks[ti].at < upto || (withEnd && toks[ti].at === upto))) {
        if (toks[ti].at >= pos) {
          out += esc(raw.slice(pos, toks[ti].at));
          pos = toks[ti].at;
        }
        out += toks[ti].text;
        ti++;
      }
      out += esc(raw.slice(pos, upto));
      pos = upto;
    }
    for (const mk of marks) {
      if (mk.s < pos) continue;
      /* 색·고딕 해제 — 규칙이 칠하지 않게 막는 것에 더해, 대화 블록(.dq.dw·.dq.jw·.dq.aw)이
         부모에서 물려주는 색까지 걷어 내도록 표시를 남깁니다 (v1.11.17) */
      if (mk.cls === '__plain') {
        flush(mk.s, true);
        out += '<span class="plain">';
        flush(mk.e, false);
        out += '</span>';
        continue;
      }
      flush(mk.s, true);
      out += '<span class="' + mk.cls + '">';
      flush(mk.e, false);
      out += '</span>';
    }
    flush(raw.length, true);
    return out;
  }

  const LEGEND = [
    { grp: '인물 · 관계', items: [
      { cls: 'c-god', name: '하나님', ex: '하나님, 주님, 여호와', color: 'var(--c-god)' },
      { cls: 'c-jesus', name: '예수님', ex: '예수, 그리스도, 인자 · 신약의 예수 어록 전체', color: 'var(--c-jesus)' },
      { cls: 'c-spirit', name: '성령님', ex: '성령, 하나님의 영', color: 'var(--c-spirit)' },
      { cls: 'c-angel', name: '천사', ex: '천사, 주의 사자, 가브리엘 · 천사가 한 말', color: 'var(--c-angel)' },
      { cls: 'c-speaker', name: '말하는 사람', ex: '베드로가 … 말하였다', color: 'var(--c-speaker)' },
      { cls: 'c-listener', name: '듣는 대상', ex: '뱀이 여자에게 …', color: 'var(--c-listener)' }
    ]},
    { grp: '때 · 수', items: [
      { cls: 'c-age', name: '나이', ex: '백 살, 서른 살', color: 'var(--c-age)' },
      { cls: 'c-dur', name: '기간 · 시기', ex: '해·달·일 · 사백 년, 사십 일', color: 'var(--c-dur)' },
      /* v1.11.21 — 규격·수량. 규빗·세겔 같은 성경 전용 단위는 이제 본문에서 자동으로 칠하고,
         사전·롱프레스로 정한 자리도 그대로 씁니다 */
      { cls: 'c-qty', name: '규격·수량', ex: '규빗·세겔·달란트·마리 등 크기·무게·개수', color: 'var(--c-qty)' }
    ]},
    /* v1.11.23 — 사람·족속의 '이름'(검정 고딕)을 범례에도 세웁니다. 색 이름은 '이름'만 씁니다. */
    { grp: '이름 · 장소', items: [
      { cls: 'c-name', name: '이름', ex: '아브람, 모세 · 사람·족속 이름', color: 'var(--ink)' },
      { cls: 'c-place', name: '지명', ex: '예루살렘, 갈릴리', color: 'var(--c-place)' }
    ]}
  ];

  /* 글자열에서 그 낱말이 몇 번 나오는가 — 「이 단어만」이 절 안 몇 번째인지 셀 때 씁니다
     (본문을 칠할 때와 꼭 같은 규칙으로 셀 수 있게, 칠하기와 같은 altSrc 를 씁니다) */
  function countOcc(text, word) {
    const w = String(word || '');
    if (!w || !text) return 0;
    let re;
    try { re = new RegExp(altSrc(w), 'g'); } catch (e) { return 0; }
    let n = 0, m;
    while ((m = re.exec(String(text)))) { n++; if (!m[0].length) re.lastIndex++; }
    return n;
  }

  global.FLColor = { colorize, LEGEND, esc, setDict, classify, isName, countOcc };
})(window);
