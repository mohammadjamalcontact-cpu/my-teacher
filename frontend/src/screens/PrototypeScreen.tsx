import AsyncStorage from "@react-native-async-storage/async-storage";
import { Ionicons } from "@react-native-vector-icons/ionicons";
import { LinearGradient } from "expo-linear-gradient";
import React, { useEffect, useMemo, useState } from "react";
import {
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

type Tab = "home" | "learn" | "tutor" | "quizzes" | "profile";
type Lesson = {
  id: string;
  title: string;
  titleAr: string;
  subject: string;
  subjectAr: string;
  level: string;
  minutes: number;
  color: string;
  icon: React.ComponentProps<typeof Ionicons>["name"];
  pages: { title: string; titleAr: string; body: string; bodyAr: string }[];
};
type QuizQuestion = {
  prompt: string;
  promptAr: string;
  options: string[];
  optionsAr: string[];
  answer: number;
  explanation: string;
  explanationAr: string;
};

const LESSONS: Lesson[] = [
  {
    id: "essay",
    title: "Academic Essay Writing",
    titleAr: "كتابة المقال الأكاديمي",
    subject: "English",
    subjectAr: "اللغة الإنجليزية",
    level: "University",
    minutes: 12,
    color: "#E9E2F7",
    icon: "create-outline",
    pages: [
      { title: "The thesis statement", titleAr: "الأطروحة", body: "A thesis statement is the central claim of an academic essay. It tells the reader what you argue and gives the essay a clear direction. A strong thesis is specific, debatable, and focused.", bodyAr: "الأطروحة هي الفكرة المركزية التي يدافع عنها المقال الأكاديمي. تخبر القارئ بما ستناقشه وتمنح المقال اتجاهًا واضحًا. يجب أن تكون محددة وقابلة للنقاش ومركزة." },
      { title: "Build a strong paragraph", titleAr: "بناء فقرة قوية", body: "A useful paragraph has a topic sentence, supporting evidence, analysis, and a link to the main argument. Evidence supports your point; analysis explains why that evidence matters.", bodyAr: "تتكون الفقرة الجيدة من جملة موضوعية ودليل داعم وتحليل ورابط بالحجة الرئيسية. يدعم الدليل فكرتك، بينما يشرح التحليل أهمية ذلك الدليل." },
      { title: "Academic tone", titleAr: "الأسلوب الأكاديمي", body: "Choose precise vocabulary, avoid unnecessary exaggeration, and support claims with evidence. Clear writing is more persuasive than complicated wording.", bodyAr: "اختر مفردات دقيقة، وتجنب المبالغة غير الضرورية، وادعم ادعاءاتك بالأدلة. الكتابة الواضحة أكثر إقناعًا من الكلمات المعقدة." },
    ],
  },
  {
    id: "translation",
    title: "Translation: Equivalence",
    titleAr: "الترجمة: التكافؤ",
    subject: "Translation",
    subjectAr: "الترجمة",
    level: "University",
    minutes: 15,
    color: "#F8E7D9",
    icon: "language-outline",
    pages: [
      { title: "What is equivalence?", titleAr: "ما هو التكافؤ؟", body: "Equivalence is the relationship between a source-text expression and a target-text expression that communicates a comparable meaning or function. It is not always a word-for-word match.", bodyAr: "التكافؤ هو العلاقة بين تعبير في النص المصدر وتعبير في النص الهدف ينقل معنى أو وظيفة متقاربة. ولا يعني بالضرورة التطابق كلمة بكلمة." },
      { title: "Context before dictionary", titleAr: "السياق قبل القاموس", body: "A dictionary gives possible meanings, while context helps you choose the most suitable one. Consider the speaker, audience, genre, tone, and purpose before selecting an equivalent.", bodyAr: "يعرض القاموس معاني محتملة، بينما يساعدك السياق على اختيار الأنسب. راعِ المتحدث والجمهور والنوع الأدبي والنبرة والهدف قبل اختيار المقابل." },
      { title: "Check your choice", titleAr: "تحقق من اختيارك", body: "Read the translated sentence naturally. Ask whether it preserves meaning, tone, and cultural function. Revise anything that sounds unnatural or misleading.", bodyAr: "اقرأ الجملة المترجمة بطبيعية. اسأل نفسك هل حافظت على المعنى والنبرة والوظيفة الثقافية؟ راجع كل ما يبدو غير طبيعي أو مضللًا." },
    ],
  },
  {
    id: "algebra",
    title: "Introduction to Algebra",
    titleAr: "مقدمة في الجبر",
    subject: "Mathematics",
    subjectAr: "الرياضيات",
    level: "School",
    minutes: 10,
    color: "#DDECE7",
    icon: "calculator-outline",
    pages: [
      { title: "Meet the variable", titleAr: "تعرّف على المتغير", body: "A variable is a symbol, usually a letter, that represents an unknown or changing value. In x + 3 = 7, x is the number we want to discover.", bodyAr: "المتغير رمز، غالبًا حرف، يمثل قيمة مجهولة أو متغيرة. في المعادلة س + ٣ = ٧، يمثل س العدد الذي نريد اكتشافه." },
      { title: "Solve an equation", titleAr: "حل معادلة", body: "To solve x + 3 = 7, subtract 3 from both sides. This keeps the equation balanced and leaves x = 4.", bodyAr: "لحل المعادلة س + ٣ = ٧، اطرح ٣ من الطرفين. تحافظ هذه العملية على توازن المعادلة وتترك س = ٤." },
    ],
  },
  {
    id: "photosynthesis",
    title: "How Plants Make Food",
    titleAr: "كيف تصنع النباتات غذاءها",
    subject: "Science",
    subjectAr: "العلوم",
    level: "School",
    minutes: 9,
    color: "#E6EDDB",
    icon: "leaf-outline",
    pages: [
      { title: "The plant's kitchen", titleAr: "مطبخ النبات", body: "Leaves contain chlorophyll, a green pigment that captures light energy. This energy helps the plant make glucose from water and carbon dioxide.", bodyAr: "تحتوي الأوراق على الكلوروفيل، وهي صبغة خضراء تلتقط طاقة الضوء. تساعد هذه الطاقة النبات على صنع الجلوكوز من الماء وثاني أكسيد الكربون." },
      { title: "The oxygen gift", titleAr: "هدية الأكسجين", body: "Oxygen is released during photosynthesis. This process supports life on Earth and connects plants, animals, and the atmosphere.", bodyAr: "ينطلق الأكسجين أثناء عملية البناء الضوئي. تدعم هذه العملية الحياة على الأرض وتربط النباتات والحيوانات والغلاف الجوي." },
    ],
  },
  {
    id: "grammar",
    title: "English Grammar: Tenses",
    titleAr: "قواعد الإنجليزية: الأزمنة",
    subject: "English",
    subjectAr: "اللغة الإنجليزية",
    level: "University",
    minutes: 11,
    color: "#E4EAF8",
    icon: "book-outline",
    pages: [
      { title: "Present simple", titleAr: "المضارع البسيط", body: "Use the present simple for habits, facts, and repeated actions. Example: She studies translation every day.", bodyAr: "يُستخدم المضارع البسيط للعادات والحقائق والأفعال المتكررة. مثال: She studies translation every day." },
      { title: "Present continuous", titleAr: "المضارع المستمر", body: "Use am, is, or are plus the -ing form for an action happening now. Example: She is studying at the moment.", bodyAr: "يُستخدم am أو is أو are مع الفعل المنتهي بـ ing للتعبير عن حدث يجري الآن. مثال: She is studying at the moment." },
    ],
  },
  {
    id: "macroeconomics",
    title: "Introduction to Economics",
    titleAr: "مقدمة في الاقتصاد",
    subject: "Economics",
    subjectAr: "الاقتصاد",
    level: "University",
    minutes: 14,
    color: "#F4E6D5",
    icon: "stats-chart-outline",
    pages: [
      { title: "Scarcity and choice", titleAr: "الندرة والاختيار", body: "Economics studies how people and societies allocate limited resources. Scarcity means choices have trade-offs and every decision has an opportunity cost.", bodyAr: "يدرس الاقتصاد كيفية توزيع الأفراد والمجتمعات للموارد المحدودة. تعني الندرة أن لكل اختيار مفاضلات وتكلفة فرصة بديلة." },
      { title: "Supply and demand", titleAr: "العرض والطلب", body: "Demand describes how much buyers are willing to purchase at different prices. Supply describes how much sellers are willing to offer.", bodyAr: "يصف الطلب الكمية التي يرغب المشترون في شرائها عند أسعار مختلفة، بينما يصف العرض الكمية التي يرغب البائعون في تقديمها." },
    ],
  },
];

const QUIZZES: { id: string; title: string; titleAr: string; subject: string; questions: QuizQuestion[] }[] = [
  {
    id: "writing",
    title: "Academic Writing Basics",
    titleAr: "أساسيات الكتابة الأكاديمية",
    subject: "English",
    questions: [
      { prompt: "What is the main purpose of a thesis statement?", promptAr: "ما الهدف الأساسي من الأطروحة؟", options: ["To list every source", "To state the essay's central claim", "To introduce a quotation", "To repeat the title"], optionsAr: ["عرض جميع المصادر", "عرض الفكرة الرئيسية للمقال", "تقديم اقتباس", "تكرار العنوان"], answer: 1, explanation: "A thesis states the central argument and guides the essay.", explanationAr: "توضح الأطروحة الحجة المركزية وتوجه المقال." },
      { prompt: "Which element explains why evidence matters?", promptAr: "أي عنصر يشرح أهمية الدليل؟", options: ["Analysis", "Title", "Page number", "Font"], optionsAr: ["التحليل", "العنوان", "رقم الصفحة", "الخط"], answer: 0, explanation: "Analysis connects evidence to the writer's claim.", explanationAr: "يربط التحليل الدليل بادعاء الكاتب." },
    ],
  },
  {
    id: "translation",
    title: "Translation Concepts",
    titleAr: "مفاهيم الترجمة",
    subject: "Translation",
    questions: [
      { prompt: "Why is context important in translation?", promptAr: "لماذا يعد السياق مهمًا في الترجمة؟", options: ["It replaces grammar", "It helps select the intended meaning", "It makes all words literal", "It removes cultural references"], optionsAr: ["يستبدل القواعد", "يساعد على اختيار المعنى المقصود", "يجعل كل الكلمات حرفية", "يزيل الإشارات الثقافية"], answer: 1, explanation: "Context narrows possible meanings and helps choose a natural equivalent.", explanationAr: "يحدد السياق المعاني الممكنة ويساعد على اختيار مقابل طبيعي." },
      { prompt: "Does equivalence always mean word-for-word translation?", promptAr: "هل يعني التكافؤ دائمًا الترجمة كلمة بكلمة؟", options: ["Yes", "No", "Only in poetry", "Only in legal texts"], optionsAr: ["نعم", "لا", "في الشعر فقط", "في النصوص القانونية فقط"], answer: 1, explanation: "Equivalence preserves meaning or function, not necessarily word order.", explanationAr: "يحافظ التكافؤ على المعنى أو الوظيفة، وليس بالضرورة ترتيب الكلمات." },
    ],
  },
  {
    id: "science",
    title: "Science Checkpoint",
    titleAr: "مراجعة العلوم",
    subject: "Science",
    questions: [
      { prompt: "Which pigment captures light for photosynthesis?", promptAr: "أي صبغة تلتقط الضوء في البناء الضوئي؟", options: ["Melanin", "Chlorophyll", "Keratin", "Hemoglobin"], optionsAr: ["الميلانين", "الكلوروفيل", "الكيراتين", "الهيموغلوبين"], answer: 1, explanation: "Chlorophyll absorbs light energy in plant cells.", explanationAr: "يمتص الكلوروفيل طاقة الضوء في خلايا النبات." },
      { prompt: "Which gas is released during photosynthesis?", promptAr: "أي غاز ينطلق أثناء البناء الضوئي؟", options: ["Nitrogen", "Carbon dioxide", "Oxygen", "Hydrogen"], optionsAr: ["النيتروجين", "ثاني أكسيد الكربون", "الأكسجين", "الهيدروجين"], answer: 2, explanation: "Oxygen is released as a product of photosynthesis.", explanationAr: "ينطلق الأكسجين كناتج لعملية البناء الضوئي." },
    ],
  },
];

const COPY = {
  en: {
    prototype: "OFFLINE PROTOTYPE", dashboard: "YOUR LEARNING SPACE", hello: "Welcome back, learner", subtitle: "A little progress every day adds up.", streak: "DAY STREAK", points: "TOTAL XP", completed: "COMPLETED", continue: "Continue learning", viewAll: "View all", today: "TODAY'S PLAN", focus: "Your next small step", start: "Start lesson", home: "Home", learn: "Learn", tutor: "AI Tutor", quizzes: "Quizzes", profile: "Profile", subjects: "Explore subjects", allLessons: "All lessons", search: "Search lessons or subjects", minutes: "min", saved: "Saved", done: "Completed", markDone: "Mark as completed", save: "Save lesson", unsave: "Remove saved", lessonContent: "Lesson content", page: "Page", next: "Next", previous: "Previous", finish: "Finish lesson", lessonSaved: "Your progress is saved on this device.", tutorTitle: "Think it through together", tutorSub: "A practice tutor for questions, ideas, and explanations.", offline: "LOCAL DEMO • NO INTERNET AI", typeQuestion: "Ask a study question...", send: "Send", tutorWelcome: "Hi! I'm your practice tutor. Tell me what you're studying, and we'll work through it one step at a time.", quizTitle: "Test your understanding", quizSub: "Short practice sets with instant feedback.", questions: "questions", begin: "Start quiz", question: "Question", check: "Check answer", correct: "Correct!", incorrect: "Not quite yet", nextQuestion: "Next question", result: "Your result", restart: "Try again", back: "Back to quizzes", profileTitle: "Your learner profile", student: "Student account", school: "School learner", university: "University learner", progress: "Study progress", preferences: "Preferences", language: "App language", english: "English", arabic: "العربية", reset: "Reset demo progress", resetNote: "This only resets sample progress stored on this phone.", noSaved: "No saved lessons yet.", noDone: "Complete a lesson to see it here.", welcomeBadge: "YOUR NEXT CHAPTER", heroTitle: "Make today count.", heroText: "Choose one lesson. Build one skill. Keep moving.", continueTitle: "Academic Essay Writing", continueSub: "English • University • 12 min", weekly: "WEEKLY MOMENTUM", weeklySub: "You're building a steady study habit.", recent: "Pick up where you left off", achievements: "Your milestones", firstStep: "First steps", learner: "Curious learner", noSearch: "No lessons match that search.", sample: "Sample content", quizComplete: "You finished the practice set.", xpEarned: "XP earned", chatHint: "Try asking: How do I write a thesis statement?", day: "Today", completedLessons: "Lessons completed", savedLessons: "Saved lessons", version: "Prototype 1.0", activity: "Learning activity", plan1: "Read one lesson", plan2: "Try a short quiz", plan3: "Review a new term",
  },
  ar: {
    prototype: "نسخة تجريبية دون اتصال", dashboard: "مساحة التعلّم الخاصة بك", hello: "أهلًا بعودتك أيها المتعلّم", subtitle: "القليل من التقدم كل يوم يصنع فرقًا.", streak: "أيام متتالية", points: "مجموع النقاط", completed: "مكتمل", continue: "تابع التعلّم", viewAll: "عرض الكل", today: "خطة اليوم", focus: "خطوتك الصغيرة القادمة", start: "ابدأ الدرس", home: "الرئيسية", learn: "التعلّم", tutor: "المعلّم الذكي", quizzes: "الاختبارات", profile: "حسابي", subjects: "استكشف المواد", allLessons: "جميع الدروس", search: "ابحث عن درس أو مادة", minutes: "دقيقة", saved: "محفوظ", done: "مكتمل", markDone: "وضع علامة مكتمل", save: "احفظ الدرس", unsave: "إزالة من المحفوظات", lessonContent: "محتوى الدرس", page: "صفحة", next: "التالي", previous: "السابق", finish: "إنهاء الدرس", lessonSaved: "يُحفظ تقدمك على هذا الجهاز.", tutorTitle: "لنفكر بالأمر معًا", tutorSub: "معلّم للتدرب على الأسئلة والأفكار والتفسيرات.", offline: "محاكاة محلية • لا يوجد ذكاء اصطناعي متصل", typeQuestion: "اكتب سؤالك الدراسي...", send: "إرسال", tutorWelcome: "مرحبًا! أنا معلّمك التدريبي. أخبرني بما تدرسه، وسنعمل عليه خطوة بخطوة.", quizTitle: "اختبر فهمك", quizSub: "تدريبات قصيرة مع ملاحظات فورية.", questions: "أسئلة", begin: "ابدأ الاختبار", question: "السؤال", check: "تحقق من الإجابة", correct: "إجابة صحيحة!", incorrect: "ليست صحيحة بعد", nextQuestion: "السؤال التالي", result: "نتيجتك", restart: "حاول مجددًا", back: "العودة للاختبارات", profileTitle: "ملفك الدراسي", student: "حساب طالب", school: "طالب مدرسة", university: "طالب جامعة", progress: "التقدم الدراسي", preferences: "التفضيلات", language: "لغة التطبيق", english: "English", arabic: "العربية", reset: "إعادة ضبط التقدم التجريبي", resetNote: "سيؤدي ذلك إلى إعادة ضبط التقدم المحفوظ على هذا الهاتف فقط.", noSaved: "لا توجد دروس محفوظة بعد.", noDone: "أكمل درسًا ليظهر هنا.", welcomeBadge: "فصلك القادم", heroTitle: "اجعل يومك مثمرًا.", heroText: "اختر درسًا. ابنِ مهارة. واصل التقدم.", continueTitle: "كتابة المقال الأكاديمي", continueSub: "الإنجليزية • جامعة • ١٢ دقيقة", weekly: "تقدمك الأسبوعي", weeklySub: "أنت تبني عادة دراسية ثابتة.", recent: "تابع من حيث توقفت", achievements: "إنجازاتك", firstStep: "الخطوات الأولى", learner: "متعلم فضولي", noSearch: "لا توجد دروس تطابق بحثك.", sample: "محتوى تجريبي", quizComplete: "أنهيت مجموعة التدريب.", xpEarned: "نقاط مكتسبة", chatHint: "جرّب أن تسأل: كيف أكتب أطروحة المقال؟", day: "اليوم", completedLessons: "الدروس المكتملة", savedLessons: "الدروس المحفوظة", version: "نسخة تجريبية ١٫٠", activity: "نشاط التعلّم", plan1: "اقرأ درسًا", plan2: "جرّب اختبارًا قصيرًا", plan3: "راجع مصطلحًا جديدًا",
  },
};

function tutorReply(question: string, lang: "en" | "ar"): string {
  const q = question.toLowerCase();
  if (lang === "ar") {
    if (/ترجم|translation|معنى|مقابل/.test(q)) return "لنبدأ بالسياق. ما الفكرة التي يريد النص الأصلي إيصالها؟ بعد ذلك قارن النبرة والجمهور قبل اختيار المقابل العربي. ما الخيارات التي فكرت بها؟";
    if (/grammar|قواعد|زمن|tense/.test(q)) return "فكر أولًا في زمن الحدث: هل هو عادة، أم يحدث الآن، أم انتهى؟ أعطني مثالًا من عندك وسنحلله معًا.";
    if (/essay|مقال|thesis|أطروحة/.test(q)) return "ابدأ بتحديد موقفك في جملة واحدة. هل تستطيع صياغة ادعاء محدد يمكن للقارئ مناقشته؟ اكتب محاولة وسنحسنها خطوة بخطوة.";
    return "سؤال جيد. لنقسمه إلى خطوات صغيرة: ما الذي تعرفه بالفعل عن الموضوع؟ وما الجزء الذي ما زال غير واضح؟";
  }
  if (/translat|meaning|equivalent|word/.test(q)) return "Start with context rather than the dictionary entry. Who is speaking, who is reading, and what effect should the phrase create? What possible equivalents have you considered?";
  if (/grammar|tense|sentence/.test(q)) return "First identify the time and function of the action. Is it a habit, something happening now, or a completed event? Share one example and we will analyse it together.";
  if (/essay|thesis|paragraph|writing/.test(q)) return "Try stating your main position in one focused sentence. A useful thesis is specific and debatable. What claim do you want your reader to accept?";
  return "Good question. Let's break it into smaller steps. What do you already know about this topic, and which part feels uncertain? I will help you reason it out rather than simply give you the answer.";
}

export default function PrototypeScreen() {
  const [tab, setTab] = useState<Tab>("home");
  const [lang, setLang] = useState<"en" | "ar">("en");
  const [saved, setSaved] = useState<string[]>(["translation"]);
  const [completed, setCompleted] = useState<string[]>([]);
  const [points, setPoints] = useState(320);
  const [hydrated, setHydrated] = useState(false);
  const [selectedLesson, setSelectedLesson] = useState<Lesson | null>(null);
  const [pageIndex, setPageIndex] = useState(0);
  const [search, setSearch] = useState("");
  const [quizId, setQuizId] = useState<string | null>(null);
  const [questionIndex, setQuestionIndex] = useState(0);
  const [answer, setAnswer] = useState<number | null>(null);
  const [score, setScore] = useState(0);
  const [quizFinished, setQuizFinished] = useState(false);
  const [chatInput, setChatInput] = useState("");
  const [messages, setMessages] = useState<{ id: number; role: "user" | "assistant"; text: string }[]>([
    { id: 1, role: "assistant", text: COPY.en.tutorWelcome },
  ]);

  const t = COPY[lang];
  const rtl = lang === "ar";
  const completedCount = completed.length;
  const quiz = useMemo(() => QUIZZES.find((item) => item.id === quizId) ?? null, [quizId]);
  const currentQuestion = quiz?.questions[questionIndex];

  useEffect(() => {
    AsyncStorage.getItem("studenthub-prototype-v1")
      .then((raw) => {
        if (!raw) return;
        const data = JSON.parse(raw);
        if (Array.isArray(data.saved)) setSaved(data.saved);
        if (Array.isArray(data.completed)) setCompleted(data.completed);
        if (typeof data.points === "number") setPoints(data.points);
        if (data.lang === "en" || data.lang === "ar") setLang(data.lang);
      })
      .catch(() => {})
      .finally(() => setHydrated(true));
  }, []);

  useEffect(() => {
    if (!hydrated) return;
    AsyncStorage.setItem("studenthub-prototype-v1", JSON.stringify({ saved, completed, points, lang })).catch(() => {});
  }, [saved, completed, points, lang, hydrated]);

  const openLesson = (lesson: Lesson) => {
    setSelectedLesson(lesson);
    setPageIndex(0);
  };
  const toggleSaved = (id: string) => setSaved((old) => old.includes(id) ? old.filter((item) => item !== id) : [...old, id]);
  const completeLesson = (lesson: Lesson) => {
    if (!completed.includes(lesson.id)) {
      setCompleted((old) => [...old, lesson.id]);
      setPoints((old) => old + 30);
    }
    setSelectedLesson(null);
  };
  const startQuiz = (id: string) => {
    setQuizId(id);
    setQuestionIndex(0);
    setAnswer(null);
    setScore(0);
    setQuizFinished(false);
  };
  const answerQuiz = () => {
    if (!currentQuestion || answer === null) return;
    const isCorrect = answer === currentQuestion.answer;
    const nextScore = score + (isCorrect ? 1 : 0);
    setScore(nextScore);
    if (questionIndex + 1 >= (quiz?.questions.length ?? 0)) {
      setQuizFinished(true);
      setPoints((old) => old + nextScore * 15);
    } else {
      setQuestionIndex((old) => old + 1);
      setAnswer(null);
    }
  };
  const sendMessage = () => {
    const value = chatInput.trim();
    if (!value) return;
    setMessages((old) => [...old, { id: Date.now(), role: "user", text: value }]);
    setChatInput("");
    const reply = tutorReply(value, lang);
    setTimeout(() => setMessages((old) => [...old, { id: Date.now() + 1, role: "assistant", text: reply }]), 420);
  };
  const filteredLessons = LESSONS.filter((lesson) => {
    const term = search.toLowerCase();
    return !term || [lesson.title, lesson.titleAr, lesson.subject, lesson.subjectAr].some((value) => value.toLowerCase().includes(term));
  });

  const nav: { key: Tab; title: string; icon: React.ComponentProps<typeof Ionicons>["name"] }[] = [
    { key: "home", title: t.home, icon: "home-outline" },
    { key: "learn", title: t.learn, icon: "book-outline" },
    { key: "tutor", title: t.tutor, icon: "sparkles-outline" },
    { key: "quizzes", title: t.quizzes, icon: "clipboard-outline" },
    { key: "profile", title: t.profile, icon: "person-outline" },
  ];

  const LessonCard = ({ lesson, compact = false }: { lesson: Lesson; compact?: boolean }) => (
    <Pressable onPress={() => openLesson(lesson)} style={[styles.lessonCard, compact && styles.lessonCompact]}>
      <View style={[styles.lessonIcon, { backgroundColor: lesson.color }]}>
        <Ionicons name={lesson.icon} size={22} color="#39342F" />
      </View>
      <View style={styles.lessonInfo}>
        <Text style={styles.lessonSubject}>{rtl ? lesson.subjectAr : lesson.subject} · {lesson.level}</Text>
        <Text style={[styles.lessonTitle, rtl && styles.rtlText]} numberOfLines={2}>{rtl ? lesson.titleAr : lesson.title}</Text>
        <View style={styles.lessonMeta}>
          <Ionicons name="time-outline" size={13} color="#77736D" />
          <Text style={styles.metaText}>{lesson.minutes} {t.minutes}</Text>
          {completed.includes(lesson.id) ? <Text style={styles.doneTag}>✓ {t.done}</Text> : null}
          {saved.includes(lesson.id) ? <Ionicons name="bookmark" size={13} color="#A23F00" /> : null}
        </View>
      </View>
      <Ionicons name="chevron-forward" size={18} color="#99938B" />
    </Pressable>
  );

  const renderHome = () => (
    <>
      <View style={styles.topHeader}>
        <View style={{ flex: 1 }}>
          <Text style={styles.eyebrow}>{t.dashboard}</Text>
          <Text style={[styles.greeting, rtl && styles.rtlText]}>{t.hello}</Text>
          <Text style={[styles.subGreeting, rtl && styles.rtlText]}>{t.subtitle}</Text>
        </View>
        <Pressable onPress={() => setTab("profile")} style={styles.avatar}><Text style={styles.avatarText}>S</Text></Pressable>
      </View>

      <LinearGradient colors={["#A23F00", "#C45C20", "#D47B45"]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.hero}>
        <View style={styles.heroOrb} />
        <Text style={styles.heroBadge}>{t.welcomeBadge}</Text>
        <Text style={[styles.heroTitle, rtl && styles.rtlText]}>{t.heroTitle}</Text>
        <Text style={[styles.heroText, rtl && styles.rtlText]}>{t.heroText}</Text>
        <Pressable onPress={() => openLesson(LESSONS[0])} style={styles.heroButton}>
          <Text style={styles.heroButtonText}>{t.start}</Text>
          <Ionicons name="arrow-forward" size={16} color="#5A260B" />
        </Pressable>
      </LinearGradient>

      <View style={styles.statsRow}>
        <View style={styles.statCard}>
          <View style={[styles.statIcon, { backgroundColor: "#F8E7D9" }]}><Ionicons name="flame" color="#A23F00" size={18} /></View>
          <Text style={styles.statValue}>3</Text>
          <Text style={styles.statLabel}>{t.streak}</Text>
        </View>
        <View style={styles.statCard}>
          <View style={[styles.statIcon, { backgroundColor: "#E9E2F7" }]}><Ionicons name="star" color="#6B4DA0" size={18} /></View>
          <Text style={styles.statValue}>{points}</Text>
          <Text style={styles.statLabel}>{t.points}</Text>
        </View>
        <View style={styles.statCard}>
          <View style={[styles.statIcon, { backgroundColor: "#DDECE7" }]}><Ionicons name="checkmark-circle" color="#397866" size={18} /></View>
          <Text style={styles.statValue}>{completedCount}</Text>
          <Text style={styles.statLabel}>{t.completed}</Text>
        </View>
      </View>

      <View style={styles.sectionHeading}>
        <View><Text style={styles.sectionTitle}>{t.continue}</Text><Text style={styles.sectionSub}>{t.focus}</Text></View>
        <Pressable onPress={() => setTab("learn")}><Text style={styles.linkText}>{t.viewAll}</Text></Pressable>
      </View>
      <Pressable onPress={() => openLesson(LESSONS[0])} style={styles.continueCard}>
        <View style={[styles.continueIcon, { backgroundColor: "#E9E2F7" }]}><Ionicons name="create-outline" size={26} color="#6B4DA0" /></View>
        <View style={{ flex: 1 }}>
          <Text style={styles.lessonTitle}>{t.continueTitle}</Text>
          <Text style={styles.metaText}>{t.continueSub}</Text>
          <View style={styles.progressTrack}><View style={[styles.progressFill, { width: "48%" }]} /></View>
          <Text style={styles.progressCaption}>48% {t.completed.toLowerCase()}</Text>
        </View>
        <Ionicons name="play-circle" color="#A23F00" size={28} />
      </Pressable>

      <View style={styles.sectionHeading}>
        <View><Text style={styles.sectionTitle}>{t.subjects}</Text><Text style={styles.sectionSub}>{t.recent}</Text></View>
        <Pressable onPress={() => setTab("learn")}><Text style={styles.linkText}>{t.viewAll}</Text></Pressable>
      </View>
      {LESSONS.slice(1, 4).map((lesson) => <LessonCard key={lesson.id} lesson={lesson} compact />)}

      <View style={styles.planCard}>
        <View style={styles.planTop}><Ionicons name="calendar-outline" size={18} color="#A23F00" /><Text style={styles.planTitle}>{t.today}</Text></View>
        {[t.plan1, t.plan2, t.plan3].map((item, index) => (
          <View key={item} style={styles.planItem}>
            <View style={[styles.planDot, index === 0 && styles.planDotActive]} />
            <Text style={styles.planText}>{item}</Text>
            <Text style={styles.planTime}>{index === 0 ? "10 min" : index === 1 ? "5 min" : "3 min"}</Text>
          </View>
        ))}
      </View>
    </>
  );

  const renderLearn = () => (
    <>
      <View style={styles.pageHeader}>
        <Text style={styles.eyebrow}>{t.sample}</Text>
        <Text style={[styles.pageTitle, rtl && styles.rtlText]}>{t.allLessons}</Text>
        <Text style={[styles.subGreeting, rtl && styles.rtlText]}>{t.subjects}</Text>
      </View>
      <View style={styles.searchBox}>
        <Ionicons name="search-outline" size={19} color="#8B857D" />
        <TextInput value={search} onChangeText={setSearch} placeholder={t.search} placeholderTextColor="#8B857D" style={[styles.searchInput, rtl && styles.rtlText]} />
        {search ? <Pressable onPress={() => setSearch("")}><Ionicons name="close-circle" size={18} color="#8B857D" /></Pressable> : null}
      </View>
      <View style={styles.filterRow}>
        <Text style={styles.filterPill}>{t.allLessons} · {filteredLessons.length}</Text>
        <Text style={styles.filterText}>School + University</Text>
      </View>
      {filteredLessons.length ? filteredLessons.map((lesson) => <LessonCard key={lesson.id} lesson={lesson} />) : <View style={styles.emptyCard}><Ionicons name="search-outline" size={28} color="#A39B91" /><Text style={styles.emptyText}>{t.noSearch}</Text></View>}
    </>
  );

  const renderTutor = () => (
    <View style={styles.tutorWrap}>
      <View style={styles.pageHeader}>
        <Text style={styles.eyebrow}>NOVA PRIME · STUDENTHUB</Text>
        <Text style={[styles.pageTitle, rtl && styles.rtlText]}>{t.tutorTitle}</Text>
        <Text style={[styles.subGreeting, rtl && styles.rtlText]}>{t.tutorSub}</Text>
      </View>
      <View style={styles.offlineBanner}><Ionicons name="information-circle-outline" size={16} color="#80552C" /><Text style={styles.offlineText}>{t.offline}</Text></View>
      <ScrollView style={styles.chatScroll} contentContainerStyle={{ paddingBottom: 18 }} keyboardShouldPersistTaps="handled">
        {messages.map((message) => (
          <View key={message.id} style={[styles.messageRow, message.role === "user" && styles.userMessageRow]}>
            {message.role === "assistant" ? <View style={styles.botAvatar}><Ionicons name="sparkles" size={16} color="#FFFFFF" /></View> : null}
            <View style={[styles.messageBubble, message.role === "user" ? styles.userBubble : styles.botBubble]}>
              <Text style={[styles.messageText, message.role === "user" && styles.userMessageText]}>{message.text}</Text>
            </View>
          </View>
        ))}
      </ScrollView>
      <View style={styles.chatHint}><Text style={styles.chatHintText}>{t.chatHint}</Text></View>
      <View style={styles.composer}>
        <TextInput value={chatInput} onChangeText={setChatInput} placeholder={t.typeQuestion} placeholderTextColor="#8B857D" multiline style={[styles.composerInput, rtl && styles.rtlText]} />
        <Pressable onPress={sendMessage} style={[styles.sendButton, !chatInput.trim() && styles.sendButtonDisabled]}><Ionicons name="arrow-up" size={20} color="#FFFFFF" /></Pressable>
      </View>
    </View>
  );

  const renderQuizzes = () => (
    <>
      <View style={styles.pageHeader}>
        <Text style={styles.eyebrow}>{t.sample}</Text>
        <Text style={[styles.pageTitle, rtl && styles.rtlText]}>{t.quizTitle}</Text>
        <Text style={[styles.subGreeting, rtl && styles.rtlText]}>{t.quizSub}</Text>
      </View>
      {QUIZZES.map((item, index) => (
        <View key={item.id} style={styles.quizCard}>
          <View style={[styles.quizIcon, { backgroundColor: index === 0 ? "#E9E2F7" : index === 1 ? "#F8E7D9" : "#DDECE7" }]}>
            <Ionicons name={index === 0 ? "create-outline" : index === 1 ? "language-outline" : "flask-outline"} size={23} color="#55483F" />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={styles.lessonSubject}>{item.subject}</Text>
            <Text style={styles.lessonTitle}>{rtl ? item.titleAr : item.title}</Text>
            <Text style={styles.metaText}>{item.questions.length} {t.questions} · Quick practice</Text>
          </View>
          <Pressable onPress={() => startQuiz(item.id)} style={styles.smallAction}><Ionicons name="arrow-forward" size={17} color="#FFFFFF" /></Pressable>
        </View>
      ))}
    </>
  );

  const renderProfile = () => (
    <>
      <View style={styles.profileHero}>
        <View style={styles.profileAvatar}><Text style={styles.profileAvatarText}>S</Text></View>
        <Text style={styles.profileName}>Student</Text>
        <Text style={styles.profileEmail}>{t.student} · demo@studenthub.local</Text>
        <View style={styles.demoTag}><View style={styles.greenDot} /><Text style={styles.demoTagText}>{t.prototype}</Text></View>
      </View>
      <View style={styles.sectionHeading}><Text style={styles.sectionTitle}>{t.progress}</Text></View>
      <View style={styles.profileStats}>
        <View style={styles.profileStat}><Text style={styles.profileStatValue}>{completedCount}</Text><Text style={styles.statLabel}>{t.completedLessons}</Text></View>
        <View style={styles.profileStat}><Text style={styles.profileStatValue}>{saved.length}</Text><Text style={styles.statLabel}>{t.savedLessons}</Text></View>
        <View style={styles.profileStat}><Text style={styles.profileStatValue}>{points}</Text><Text style={styles.statLabel}>{t.points}</Text></View>
      </View>
      <View style={styles.settingsCard}>
        <Text style={styles.settingsTitle}>{t.preferences}</Text>
        <Text style={styles.settingsLabel}>{t.language}</Text>
        <View style={styles.languageChoices}>
          <Pressable onPress={() => setLang("en")} style={[styles.languageChoice, lang === "en" && styles.languageChoiceActive]}><Text style={[styles.languageChoiceText, lang === "en" && styles.languageChoiceTextActive]}>English</Text></Pressable>
          <Pressable onPress={() => setLang("ar")} style={[styles.languageChoice, lang === "ar" && styles.languageChoiceActive]}><Text style={[styles.languageChoiceText, lang === "ar" && styles.languageChoiceTextActive]}>العربية</Text></Pressable>
        </View>
        <View style={styles.settingsDivider} />
        <Text style={styles.settingsTitle}>{t.achievements}</Text>
        <View style={styles.achievement}><View style={styles.achievementIcon}><Ionicons name="rocket-outline" size={19} color="#A23F00" /></View><View style={{ flex: 1 }}><Text style={styles.achievementTitle}>{t.firstStep}</Text><Text style={styles.metaText}>{t.learner}</Text></View><Ionicons name="checkmark-circle" size={20} color="#397866" /></View>
        <View style={styles.settingsDivider} />
        <Text style={styles.settingsLabel}>{t.resetNote}</Text>
        <Pressable onPress={() => { setSaved(["translation"]); setCompleted([]); setPoints(320); setMessages([{ id: 1, role: "assistant", text: COPY[lang].tutorWelcome }]); }} style={styles.resetButton}><Ionicons name="refresh-outline" size={17} color="#A23F00" /><Text style={styles.resetText}>{t.reset}</Text></Pressable>
      </View>
      <Text style={styles.version}>{t.version} · StudentHub</Text>
    </>
  );

  return (
    <SafeAreaView style={styles.safe} edges={["top", "left", "right"]}>
      <View style={styles.appHeader}>
        <View style={styles.brandMark}><Ionicons name="school" color="#FFFFFF" size={19} /></View>
        <Text style={styles.brandName}>StudentHub</Text>
        <View style={styles.headerSpacer} />
        <View style={styles.prototypePill}><View style={styles.greenDot} /><Text style={styles.prototypePillText}>{t.prototype}</Text></View>
      </View>

      <ScrollView style={styles.content} contentContainerStyle={styles.contentInner} showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled">
        {tab === "home" ? renderHome() : null}
        {tab === "learn" ? renderLearn() : null}
        {tab === "tutor" ? renderTutor() : null}
        {tab === "quizzes" ? renderQuizzes() : null}
        {tab === "profile" ? renderProfile() : null}
      </ScrollView>

      <View style={styles.bottomNav}>
        {nav.map((item) => {
          const active = item.key === tab;
          return (
            <Pressable key={item.key} onPress={() => setTab(item.key)} style={styles.navItem}>
              <View style={[styles.navIconWrap, active && styles.navIconActive]}><Ionicons name={item.icon} size={20} color={active ? "#FFFFFF" : "#77736D"} /></View>
              <Text style={[styles.navLabel, active && styles.navLabelActive]}>{item.title}</Text>
            </Pressable>
          );
        })}
      </View>

      <Modal visible={!!selectedLesson} animationType="slide" onRequestClose={() => setSelectedLesson(null)}>
        <SafeAreaView style={styles.modalSafe}>
          {selectedLesson ? (
            <>
              <View style={styles.modalHeader}>
                <Pressable onPress={() => setSelectedLesson(null)} style={styles.backButton}><Ionicons name="chevron-back" size={21} color="#39342F" /><Text style={styles.backText}>{t.back}</Text></Pressable>
                <Pressable onPress={() => toggleSaved(selectedLesson.id)} style={styles.bookmarkButton}><Ionicons name={saved.includes(selectedLesson.id) ? "bookmark" : "bookmark-outline"} size={20} color="#A23F00" /></Pressable>
              </View>
              <ScrollView contentContainerStyle={styles.lessonModalContent}>
                <View style={[styles.lessonHeroIcon, { backgroundColor: selectedLesson.color }]}><Ionicons name={selectedLesson.icon} size={34} color="#39342F" /></View>
                <Text style={styles.lessonSubject}>{rtl ? selectedLesson.subjectAr : selectedLesson.subject} · {selectedLesson.level}</Text>
                <Text style={[styles.modalTitle, rtl && styles.rtlText]}>{rtl ? selectedLesson.titleAr : selectedLesson.title}</Text>
                <Text style={styles.metaText}>{selectedLesson.minutes} {t.minutes} · {selectedLesson.pages.length} {t.page.toLowerCase()}s</Text>
                <View style={styles.modalProgress}><View style={[styles.modalProgressFill, { width: (((pageIndex + 1) / selectedLesson.pages.length) * 100) + "%" }]} /></View>
                <View style={styles.lessonPageCard}>
                  <Text style={styles.pageCounter}>{t.page} {pageIndex + 1} / {selectedLesson.pages.length}</Text>
                  <Text style={[styles.lessonPageTitle, rtl && styles.rtlText]}>{rtl ? selectedLesson.pages[pageIndex].titleAr : selectedLesson.pages[pageIndex].title}</Text>
                  <Text style={[styles.lessonBody, rtl && styles.rtlText]}>{rtl ? selectedLesson.pages[pageIndex].bodyAr : selectedLesson.pages[pageIndex].body}</Text>
                </View>
                <View style={styles.pageNav}>
                  <Pressable disabled={pageIndex === 0} onPress={() => setPageIndex((old) => Math.max(0, old - 1))} style={[styles.pageNavButton, pageIndex === 0 && styles.disabledButton]}><Ionicons name="chevron-back" size={17} color="#5A5148" /><Text style={styles.pageNavText}>{t.previous}</Text></Pressable>
                  {pageIndex + 1 < selectedLesson.pages.length ? (
                    <Pressable onPress={() => setPageIndex((old) => old + 1)} style={styles.nextButton}><Text style={styles.nextButtonText}>{t.next}</Text><Ionicons name="chevron-forward" size={17} color="#FFFFFF" /></Pressable>
                  ) : (
                    <Pressable onPress={() => completeLesson(selectedLesson)} style={styles.nextButton}><Text style={styles.nextButtonText}>{completed.includes(selectedLesson.id) ? t.done : t.finish}</Text><Ionicons name="checkmark" size={17} color="#FFFFFF" /></Pressable>
                  )}
                </View>
                <Text style={styles.savedNote}>{t.lessonSaved}</Text>
              </ScrollView>
            </>
          ) : null}
        </SafeAreaView>
      </Modal>

      <Modal visible={!!quizId} animationType="slide" onRequestClose={() => setQuizId(null)}>
        <SafeAreaView style={styles.modalSafe}>
          <View style={styles.modalHeader}>
            <Pressable onPress={() => setQuizId(null)} style={styles.backButton}><Ionicons name="chevron-back" size={21} color="#39342F" /><Text style={styles.backText}>{t.back}</Text></Pressable>
            <Text style={styles.quizProgress}>{quizFinished ? t.result : (questionIndex + 1) + " / " + (quiz?.questions.length ?? 0)}</Text>
          </View>
          {quiz && quizFinished ? (
            <View style={styles.resultWrap}>
              <View style={styles.resultIcon}><Ionicons name="trophy" size={36} color="#A23F00" /></View>
              <Text style={styles.resultTitle}>{t.result}</Text>
              <Text style={styles.resultScore}>{score} / {quiz.questions.length}</Text>
              <Text style={styles.resultSub}>{t.quizComplete}</Text>
              <Text style={styles.xpText}>+{score * 15} {t.xpEarned}</Text>
              <Pressable onPress={() => startQuiz(quiz.id)} style={styles.nextButton}><Text style={styles.nextButtonText}>{t.restart}</Text></Pressable>
              <Pressable onPress={() => setQuizId(null)} style={styles.resultBack}><Text style={styles.linkText}>{t.back}</Text></Pressable>
            </View>
          ) : quiz && currentQuestion ? (
            <ScrollView contentContainerStyle={styles.quizModalContent}>
              <Text style={styles.eyebrow}>{rtl ? quiz.titleAr : quiz.title}</Text>
              <Text style={styles.modalTitle}>{t.question} {questionIndex + 1}</Text>
              <View style={styles.quizQuestionCard}><Text style={[styles.quizPrompt, rtl && styles.rtlText]}>{rtl ? currentQuestion.promptAr : currentQuestion.prompt}</Text></View>
              {currentQuestion.options.map((option, index) => {
                const picked = answer === index;
                const isCorrect = answer !== null && index === currentQuestion.answer;
                return (
                  <Pressable key={option} disabled={answer !== null} onPress={() => setAnswer(index)} style={[styles.answerOption, picked && styles.answerPicked, isCorrect && styles.answerCorrect]}>
                    <View style={[styles.answerLetter, picked && styles.answerLetterPicked]}><Text style={[styles.answerLetterText, picked && styles.answerLetterTextPicked]}>{String.fromCharCode(65 + index)}</Text></View>
                    <Text style={[styles.answerText, rtl && styles.rtlText]}>{rtl ? currentQuestion.optionsAr[index] : option}</Text>
                    {isCorrect ? <Ionicons name="checkmark-circle" size={19} color="#397866" /> : null}
                    {picked && !isCorrect ? <Ionicons name="close-circle" size={19} color="#B34A3F" /> : null}
                  </Pressable>
                );
              })}
              {answer !== null ? <View style={styles.explanation}><Text style={styles.explanationTitle}>{answer === currentQuestion.answer ? t.correct : t.incorrect}</Text><Text style={styles.explanationText}>{rtl ? currentQuestion.explanationAr : currentQuestion.explanation}</Text></View> : null}
              <Pressable disabled={answer === null} onPress={answerQuiz} style={[styles.nextButton, answer === null && styles.disabledButton]}><Text style={styles.nextButtonText}>{answer === null ? t.check : questionIndex + 1 === quiz.questions.length ? t.result : t.nextQuestion}</Text><Ionicons name="arrow-forward" size={17} color="#FFFFFF" /></Pressable>
            </ScrollView>
          ) : null}
        </SafeAreaView>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: "#FBF9F4" },
  appHeader: { height: 58, flexDirection: "row", alignItems: "center", paddingHorizontal: 20, borderBottomWidth: 1, borderBottomColor: "#EEE9E0", backgroundColor: "#FBF9F4" },
  brandMark: { width: 30, height: 30, borderRadius: 10, backgroundColor: "#A23F00", alignItems: "center", justifyContent: "center" },
  brandName: { fontSize: 17, fontWeight: "800", color: "#26231F", marginLeft: 9, letterSpacing: -0.4 },
  headerSpacer: { flex: 1 },
  prototypePill: { flexDirection: "row", alignItems: "center", gap: 6, backgroundColor: "#E9F1E9", paddingHorizontal: 9, paddingVertical: 6, borderRadius: 20 },
  prototypePillText: { fontSize: 9, fontWeight: "800", letterSpacing: 0.5, color: "#476653" },
  greenDot: { width: 6, height: 6, borderRadius: 4, backgroundColor: "#4A8B61" },
  content: { flex: 1 },
  contentInner: { paddingHorizontal: 20, paddingTop: 20, paddingBottom: 26 },
  topHeader: { flexDirection: "row", alignItems: "center", marginBottom: 19 },
  eyebrow: { fontSize: 10, fontWeight: "800", letterSpacing: 1.25, color: "#A45A2D", marginBottom: 7 },
  greeting: { fontSize: 24, lineHeight: 30, fontWeight: "800", letterSpacing: -0.8, color: "#29251F" },
  subGreeting: { fontSize: 13, lineHeight: 19, color: "#746E65", marginTop: 4 },
  avatar: { width: 43, height: 43, borderRadius: 15, backgroundColor: "#EBDCCD", alignItems: "center", justifyContent: "center", marginLeft: 12 },
  avatarText: { fontSize: 17, fontWeight: "800", color: "#874018" },
  hero: { borderRadius: 23, padding: 22, overflow: "hidden", marginBottom: 15, minHeight: 196, justifyContent: "center" },
  heroOrb: { position: "absolute", width: 210, height: 210, borderRadius: 110, right: -64, top: -100, backgroundColor: "rgba(255,255,255,0.12)" },
  heroBadge: { fontSize: 9, fontWeight: "800", letterSpacing: 1.4, color: "#FBE4D3", marginBottom: 10 },
  heroTitle: { fontSize: 29, lineHeight: 34, fontWeight: "900", color: "#FFFFFF", letterSpacing: -0.8 },
  heroText: { fontSize: 13, lineHeight: 19, color: "#FCEDE4", marginTop: 6, maxWidth: 250 },
  heroButton: { alignSelf: "flex-start", marginTop: 16, paddingHorizontal: 14, paddingVertical: 10, borderRadius: 12, backgroundColor: "#FFF0E5", flexDirection: "row", alignItems: "center", gap: 8 },
  heroButtonText: { color: "#5A260B", fontSize: 12, fontWeight: "800" },
  statsRow: { flexDirection: "row", gap: 9, marginBottom: 25 },
  statCard: { flex: 1, backgroundColor: "#FFFFFF", borderWidth: 1, borderColor: "#EEE9E0", borderRadius: 16, padding: 11, minHeight: 103 },
  statIcon: { width: 30, height: 30, borderRadius: 10, alignItems: "center", justifyContent: "center", marginBottom: 8 },
  statValue: { fontSize: 19, fontWeight: "900", color: "#29251F" },
  statLabel: { fontSize: 8, lineHeight: 11, fontWeight: "800", color: "#777168", letterSpacing: 0.45, marginTop: 3 },
  sectionHeading: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginTop: 5, marginBottom: 12 },
  sectionTitle: { fontSize: 17, fontWeight: "800", color: "#29251F", letterSpacing: -0.4 },
  sectionSub: { color: "#827B71", fontSize: 11, marginTop: 3 },
  linkText: { fontSize: 12, color: "#A23F00", fontWeight: "800" },
  continueCard: { flexDirection: "row", alignItems: "center", gap: 12, borderRadius: 18, borderWidth: 1, borderColor: "#EEE9E0", backgroundColor: "#FFFFFF", padding: 14, marginBottom: 24 },
  continueIcon: { width: 49, height: 49, borderRadius: 15, alignItems: "center", justifyContent: "center" },
  progressTrack: { height: 5, backgroundColor: "#EEE9E0", borderRadius: 5, marginTop: 9, overflow: "hidden" },
  progressFill: { height: 5, backgroundColor: "#A23F00", borderRadius: 5 },
  progressCaption: { fontSize: 9, color: "#827B71", marginTop: 4 },
  lessonCard: { flexDirection: "row", alignItems: "center", gap: 12, padding: 13, borderRadius: 17, borderWidth: 1, borderColor: "#EEE9E0", backgroundColor: "#FFFFFF", marginBottom: 10 },
  lessonCompact: { paddingVertical: 11 },
  lessonIcon: { width: 48, height: 48, borderRadius: 15, alignItems: "center", justifyContent: "center" },
  lessonInfo: { flex: 1 },
  lessonSubject: { color: "#A45A2D", fontSize: 10, fontWeight: "800", marginBottom: 4 },
  lessonTitle: { fontSize: 14, lineHeight: 18, color: "#302B25", fontWeight: "800" },
  lessonMeta: { flexDirection: "row", alignItems: "center", gap: 5, marginTop: 7 },
  metaText: { color: "#827B71", fontSize: 10, lineHeight: 15 },
  doneTag: { fontSize: 9, color: "#397866", fontWeight: "800", marginLeft: 4 },
  planCard: { marginTop: 14, borderRadius: 18, padding: 16, backgroundColor: "#F3EEE6", marginBottom: 12 },
  planTop: { flexDirection: "row", alignItems: "center", gap: 8, marginBottom: 12 },
  planTitle: { color: "#3A332C", fontSize: 13, fontWeight: "800" },
  planItem: { flexDirection: "row", alignItems: "center", paddingVertical: 8, borderTopWidth: 1, borderTopColor: "#E7E0D5" },
  planDot: { width: 8, height: 8, borderRadius: 4, borderWidth: 1.5, borderColor: "#B3A99B", marginRight: 10 },
  planDotActive: { borderColor: "#A23F00", backgroundColor: "#A23F00" },
  planText: { flex: 1, fontSize: 12, color: "#514A41", fontWeight: "600" },
  planTime: { fontSize: 10, color: "#827B71" },
  pageHeader: { marginTop: 6, marginBottom: 18 },
  pageTitle: { fontSize: 27, fontWeight: "900", color: "#29251F", letterSpacing: -0.7 },
  searchBox: { flexDirection: "row", alignItems: "center", gap: 9, borderWidth: 1, borderColor: "#E7E0D5", borderRadius: 14, paddingHorizontal: 13, height: 48, backgroundColor: "#FFFFFF", marginBottom: 12 },
  searchInput: { flex: 1, color: "#302B25", fontSize: 13, paddingVertical: 0 },
  filterRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginBottom: 12 },
  filterPill: { fontSize: 10, fontWeight: "800", color: "#874018", backgroundColor: "#F8E7D9", paddingHorizontal: 10, paddingVertical: 6, borderRadius: 20, overflow: "hidden" },
  filterText: { fontSize: 10, color: "#827B71" },
  emptyCard: { minHeight: 150, borderRadius: 18, borderWidth: 1, borderColor: "#EEE9E0", backgroundColor: "#FFFFFF", alignItems: "center", justifyContent: "center", gap: 10 },
  emptyText: { fontSize: 12, color: "#827B71" },
  tutorWrap: { flex: 1, minHeight: 500 },
  offlineBanner: { borderRadius: 12, backgroundColor: "#F7EBDD", padding: 10, flexDirection: "row", alignItems: "center", gap: 7, marginBottom: 14 },
  offlineText: { color: "#80552C", fontSize: 9, fontWeight: "800", letterSpacing: 0.35, flex: 1 },
  chatScroll: { flex: 1, maxHeight: 440 },
  messageRow: { flexDirection: "row", alignItems: "flex-end", gap: 8, marginBottom: 13 },
  userMessageRow: { justifyContent: "flex-end" },
  botAvatar: { width: 27, height: 27, borderRadius: 10, backgroundColor: "#A23F00", alignItems: "center", justifyContent: "center" },
  messageBubble: { maxWidth: "83%", borderRadius: 17, padding: 12 },
  botBubble: { backgroundColor: "#FFFFFF", borderWidth: 1, borderColor: "#EEE9E0", borderBottomLeftRadius: 5 },
  userBubble: { backgroundColor: "#A23F00", borderBottomRightRadius: 5 },
  messageText: { fontSize: 12, lineHeight: 18, color: "#38332D" },
  userMessageText: { color: "#FFFFFF" },
  chatHint: { paddingVertical: 7 },
  chatHintText: { color: "#8B857D", fontSize: 10, textAlign: "center" },
  composer: { minHeight: 51, borderRadius: 16, borderWidth: 1, borderColor: "#E7E0D5", backgroundColor: "#FFFFFF", paddingLeft: 12, paddingRight: 6, paddingVertical: 5, flexDirection: "row", alignItems: "center", gap: 8 },
  composerInput: { flex: 1, minHeight: 38, maxHeight: 90, color: "#302B25", fontSize: 12, paddingTop: 8, paddingBottom: 8 },
  sendButton: { width: 38, height: 38, borderRadius: 13, backgroundColor: "#A23F00", alignItems: "center", justifyContent: "center" },
  sendButtonDisabled: { opacity: 0.45 },
  quizCard: { flexDirection: "row", alignItems: "center", gap: 12, backgroundColor: "#FFFFFF", borderRadius: 17, borderWidth: 1, borderColor: "#EEE9E0", padding: 13, marginBottom: 11 },
  quizIcon: { width: 47, height: 47, borderRadius: 15, alignItems: "center", justifyContent: "center" },
  smallAction: { width: 34, height: 34, borderRadius: 12, backgroundColor: "#A23F00", alignItems: "center", justifyContent: "center" },
  profileHero: { backgroundColor: "#FFFFFF", borderRadius: 21, borderWidth: 1, borderColor: "#EEE9E0", padding: 22, alignItems: "center", marginBottom: 19 },
  profileAvatar: { width: 72, height: 72, borderRadius: 24, backgroundColor: "#EBDCCD", alignItems: "center", justifyContent: "center", marginBottom: 10 },
  profileAvatarText: { color: "#874018", fontSize: 27, fontWeight: "900" },
  profileName: { color: "#29251F", fontSize: 20, fontWeight: "900" },
  profileEmail: { color: "#827B71", fontSize: 11, marginTop: 4 },
  demoTag: { flexDirection: "row", alignItems: "center", gap: 6, borderRadius: 20, backgroundColor: "#E9F1E9", paddingHorizontal: 10, paddingVertical: 6, marginTop: 12 },
  demoTagText: { color: "#476653", fontSize: 8, fontWeight: "800", letterSpacing: 0.55 },
  profileStats: { flexDirection: "row", gap: 8, marginBottom: 19 },
  profileStat: { flex: 1, backgroundColor: "#FFFFFF", borderWidth: 1, borderColor: "#EEE9E0", borderRadius: 15, padding: 13 },
  profileStatValue: { fontSize: 20, fontWeight: "900", color: "#29251F" },
  settingsCard: { borderRadius: 18, borderWidth: 1, borderColor: "#EEE9E0", backgroundColor: "#FFFFFF", padding: 16 },
  settingsTitle: { fontSize: 14, fontWeight: "800", color: "#302B25", marginBottom: 12 },
  settingsLabel: { fontSize: 11, color: "#827B71", marginBottom: 9 },
  languageChoices: { flexDirection: "row", gap: 8 },
  languageChoice: { flex: 1, borderRadius: 12, padding: 11, alignItems: "center", backgroundColor: "#F5F1EA", borderWidth: 1, borderColor: "#F5F1EA" },
  languageChoiceActive: { backgroundColor: "#F8E7D9", borderColor: "#DDA47F" },
  languageChoiceText: { color: "#6D655C", fontSize: 12, fontWeight: "700" },
  languageChoiceTextActive: { color: "#874018" },
  settingsDivider: { height: 1, backgroundColor: "#EEE9E0", marginVertical: 16 },
  achievement: { flexDirection: "row", alignItems: "center", gap: 10 },
  achievementIcon: { width: 37, height: 37, borderRadius: 12, backgroundColor: "#F8E7D9", alignItems: "center", justifyContent: "center" },
  achievementTitle: { color: "#302B25", fontWeight: "800", fontSize: 12 },
  resetButton: { flexDirection: "row", alignItems: "center", gap: 7, alignSelf: "flex-start", paddingVertical: 8 },
  resetText: { fontSize: 11, color: "#A23F00", fontWeight: "800" },
  version: { textAlign: "center", color: "#91897F", fontSize: 10, marginTop: 18, marginBottom: 12 },
  bottomNav: { height: 71, backgroundColor: "#FFFFFF", borderTopWidth: 1, borderTopColor: "#EEE9E0", flexDirection: "row", alignItems: "center", justifyContent: "space-around", paddingHorizontal: 5, paddingBottom: 4 },
  navItem: { width: "20%", alignItems: "center", justifyContent: "center", gap: 3 },
  navIconWrap: { width: 39, height: 27, borderRadius: 14, alignItems: "center", justifyContent: "center" },
  navIconActive: { backgroundColor: "#A23F00" },
  navLabel: { color: "#80796F", fontSize: 9, fontWeight: "700" },
  navLabelActive: { color: "#A23F00" },
  modalSafe: { flex: 1, backgroundColor: "#FBF9F4" },
  modalHeader: { height: 56, paddingHorizontal: 19, flexDirection: "row", alignItems: "center", justifyContent: "space-between", borderBottomWidth: 1, borderBottomColor: "#EEE9E0" },
  backButton: { flexDirection: "row", alignItems: "center", gap: 5, minHeight: 40 },
  backText: { color: "#5B534A", fontSize: 12, fontWeight: "700" },
  bookmarkButton: { width: 40, height: 40, alignItems: "center", justifyContent: "center", borderRadius: 13, backgroundColor: "#F8E7D9" },
  lessonModalContent: { padding: 22, paddingBottom: 34 },
  lessonHeroIcon: { width: 66, height: 66, borderRadius: 21, alignItems: "center", justifyContent: "center", marginBottom: 19 },
  modalTitle: { fontSize: 25, lineHeight: 31, fontWeight: "900", color: "#29251F", letterSpacing: -0.6, marginTop: 6, marginBottom: 6 },
  modalProgress: { height: 6, borderRadius: 8, backgroundColor: "#EAE4DB", marginTop: 22, marginBottom: 18, overflow: "hidden" },
  modalProgressFill: { height: 6, backgroundColor: "#A23F00", borderRadius: 8 },
  lessonPageCard: { backgroundColor: "#FFFFFF", borderRadius: 19, borderWidth: 1, borderColor: "#EEE9E0", padding: 19, minHeight: 260 },
  pageCounter: { color: "#A45A2D", fontSize: 10, fontWeight: "800", letterSpacing: 0.65, marginBottom: 15 },
  lessonPageTitle: { color: "#302B25", fontSize: 19, fontWeight: "800", marginBottom: 14 },
  lessonBody: { color: "#5F584F", fontSize: 15, lineHeight: 25 },
  pageNav: { flexDirection: "row", justifyContent: "space-between", gap: 10, marginTop: 16 },
  pageNavButton: { flex: 1, height: 48, borderRadius: 13, borderWidth: 1, borderColor: "#DDD5C9", alignItems: "center", justifyContent: "center", flexDirection: "row", gap: 5 },
  pageNavText: { color: "#5A5148", fontSize: 12, fontWeight: "800" },
  nextButton: { minHeight: 48, paddingHorizontal: 18, borderRadius: 13, backgroundColor: "#A23F00", alignItems: "center", justifyContent: "center", flexDirection: "row", gap: 8, marginTop: 13 },
  nextButtonText: { color: "#FFFFFF", fontSize: 12, fontWeight: "800" },
  disabledButton: { opacity: 0.4 },
  savedNote: { textAlign: "center", color: "#928A80", fontSize: 10, marginTop: 15 },
  quizProgress: { color: "#7B736A", fontSize: 11, fontWeight: "800" },
  quizModalContent: { padding: 22, paddingBottom: 35 },
  quizQuestionCard: { backgroundColor: "#FFFFFF", borderRadius: 18, borderWidth: 1, borderColor: "#EEE9E0", padding: 19, marginTop: 13, marginBottom: 15 },
  quizPrompt: { color: "#302B25", fontSize: 17, lineHeight: 25, fontWeight: "800" },
  answerOption: { minHeight: 54, flexDirection: "row", alignItems: "center", borderWidth: 1, borderColor: "#E9E2D8", borderRadius: 14, padding: 10, gap: 11, marginBottom: 9, backgroundColor: "#FFFFFF" },
  answerPicked: { borderColor: "#C66A34", backgroundColor: "#FFF6EF" },
  answerCorrect: { borderColor: "#65A18A", backgroundColor: "#EFF7F2" },
  answerLetter: { width: 29, height: 29, borderRadius: 9, backgroundColor: "#F1ECE4", alignItems: "center", justifyContent: "center" },
  answerLetterPicked: { backgroundColor: "#A23F00" },
  answerLetterText: { fontSize: 11, color: "#71685F", fontWeight: "800" },
  answerLetterTextPicked: { color: "#FFFFFF" },
  answerText: { color: "#3E3831", fontSize: 12, fontWeight: "600", flex: 1 },
  explanation: { backgroundColor: "#F1F5EF", borderRadius: 13, padding: 13, marginTop: 5 },
  explanationTitle: { color: "#397866", fontSize: 12, fontWeight: "900", marginBottom: 4 },
  explanationText: { color: "#526459", fontSize: 11, lineHeight: 17 },
  resultWrap: { flex: 1, padding: 25, alignItems: "center", justifyContent: "center" },
  resultIcon: { width: 76, height: 76, borderRadius: 26, alignItems: "center", justifyContent: "center", backgroundColor: "#F8E7D9" },
  resultTitle: { fontSize: 24, fontWeight: "900", color: "#29251F", marginTop: 16 },
  resultScore: { fontSize: 42, fontWeight: "900", color: "#A23F00", marginTop: 12 },
  resultSub: { color: "#746E65", fontSize: 12, marginTop: 7, textAlign: "center" },
  xpText: { color: "#397866", fontSize: 13, fontWeight: "900", marginTop: 11 },
  resultBack: { padding: 14 },
  rtlText: { textAlign: "right" },
});
