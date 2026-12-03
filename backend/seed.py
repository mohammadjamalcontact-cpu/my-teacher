"""Demo content seeding. Runs on startup only when the users collection is empty."""
import os
from datetime import timezone

import bcrypt
from motor.motor_asyncio import AsyncIOMotorDatabase

from models import PhraseDoc, QuizDoc, UserDoc, utcnow

IMG_STUDY = "https://images.unsplash.com/photo-1523240795612-9a054b0db644?auto=format&fit=crop&w=800&q=80"
IMG_DESK = "https://images.unsplash.com/photo-1434030216411-0b793f4b4173?auto=format&fit=crop&w=800&q=80"
IMG_LIBRARY = "https://images.unsplash.com/photo-1497633762265-9d179a990aa6?auto=format&fit=crop&w=800&q=80"

LESSONS = [
    {
        "lesson_id": "les_algebra",
        "type": "book",
        "level": "school",
        "subject": "Math",
        "title_en": "Introduction to Algebra",
        "title_ar": "مقدمة في الجبر",
        "description_en": "Meet the unknown: variables, expressions and your first equations, explained step by step.",
        "description_ar": "تعرّف على المجهول: المتغيرات والتعابير وأولى المعادلات، خطوة بخطوة.",
        "thumbnail_url": IMG_STUDY,
        "book_pages": [
            {"title_en": "What is a variable?", "title_ar": "ما هو المتغير؟", "body_en": "A variable is a letter that hides a number we do not know yet, like a mystery box. In x + 3 = 7, the letter x is hiding a number. Our mission is to discover it.", "body_ar": "المتغير هو حرف يخفي رقمًا لا نعرفه بعد، مثل صندوق غامض. في المعادلة س + ٣ = ٧، الحرف «س» يخفي رقمًا. مهمتنا هي اكتشافه."},
            {"title_en": "Expressions and equations", "title_ar": "التعابير والمعادلات", "body_en": "An expression like 2x + 5 is a phrase; an equation like 2x + 5 = 11 is a full sentence with an equals sign. Equations tell us that two things have the same value, and that is our clue.", "body_ar": "التعبير مثل ٢س + ٥ يشبه العبارة، أما المعادلة مثل ٢س + ٥ = ١١ فهي جملة كاملة فيها علامة التساوي. المعادلة تخبرنا أن شيئين لهما القيمة نفسها، وهذا هو دليلنا."},
            {"title_en": "Solving your first equation", "title_ar": "حل أول معادلة", "body_en": "To solve x + 3 = 7, undo what was done to x: subtract 3 from both sides, leaving x = 4. Whatever you do to one side, you must do to the other to keep the balance.", "body_ar": "لحل المعادلة س + ٣ = ٧، نقوم بعكس ما فُعل مع «س»: نطرح ٣ من الطرفين، فيتبقى س = ٤. أي عملية تجريها على طرف يجب أن تجريها على الطرف الآخر للحفاظ على التوازن."},
            {"title_en": "Practice like a champion", "title_ar": "تمرّن كأبطال", "body_en": "Try 2x = 10 on your own. Divide both sides by 2 and you get x = 5. Ten minutes of daily practice builds more skill than three hours once a week.", "body_ar": "جرّب بنفسك حل ٢س = ١٠. اقسم الطرفين على ٢ فتحصل على س = ٥. عشر دقائق من التدريب اليومي تبني مهارة أكبر من ثلاث ساعات مرة في الأسبوع."},
        ],
    },
    {
        "lesson_id": "les_photosynthesis",
        "type": "book",
        "level": "school",
        "subject": "Science",
        "title_en": "Photosynthesis: How Plants Eat Sunlight",
        "title_ar": "التركيب الضوئي: كيف تتغذى النباتات على ضوء الشمس",
        "description_en": "Discover the recipe plants use to turn sunlight, water and air into food and oxygen.",
        "description_ar": "اكتشف الوصفة التي تستخدمها النباتات لتحويل ضوء الشمس والماء والهواء إلى غذاء وأكسجين.",
        "thumbnail_url": IMG_DESK,
        "book_pages": [
            {"title_en": "The plant's kitchen", "title_ar": "مطبخ النبات", "body_en": "Leaves are tiny kitchens. Inside them, chlorophyll captures sunlight the way a solar panel captures energy.", "body_ar": "الأوراق مطابخ صغيرة. بداخلها يلتقط الكلوروفيل ضوء الشمس كما تلتقط الألواح الشمسية الطاقة."},
            {"title_en": "The ingredients", "title_ar": "المكونات", "body_en": "The recipe needs three ingredients: sunlight, water from the roots, and carbon dioxide from the air. Mix them and the plant makes sugar for food.", "body_ar": "تحتاج الوصفة ثلاثة مكونات: ضوء الشمس، والماء من الجذور، وثاني أكسيد الكربون من الهواء. اخلطها فيصنع النبات السكر الغذاء له."},
            {"title_en": "The gift of oxygen", "title_ar": "هدية الأكسجين", "body_en": "Photosynthesis releases oxygen as a leftover gift. Almost every breath you take was made by a plant or algae. Thank a tree today!", "body_ar": "يُطلق التركيب الضوئي الأكسجين كهدية متبقية. كل نفس تتنفسه تقريبًا صنعته نبتة أو طحلب. اشكر شجرة اليوم!"},
        ],
    },
    {
        "lesson_id": "les_arabic_sentence",
        "type": "book",
        "level": "school",
        "subject": "Arabic",
        "title_en": "Arabic Grammar: The Nominal Sentence",
        "title_ar": "قواعد اللغة العربية: الجملة الاسمية",
        "description_en": "Learn the two parts of the nominal sentence and how to build correct Arabic sentences.",
        "description_ar": "تعلّم ركنا الجملة الاسمية وكيفية تكوين جمل عربية صحيحة.",
        "thumbnail_url": IMG_LIBRARY,
        "book_pages": [
            {"title_en": "Two pillars", "title_ar": "ركنان", "body_en": "The nominal sentence has two pillars: the subject (مبتدأ) and the predicate (خبر). In «العلمُ نورٌ», the word العلم is the subject and نور is the predicate.", "body_ar": "الجملة الاسمية لها ركان: المبتدأ والخبر. في جملة «العلمُ نورٌ»، كلمة «العلم» مبتدأ وكلمة «نور» خبر."},
            {"title_en": "Agreement", "title_ar": "المطابقة", "body_en": "The predicate matches the subject in gender and number: «الطالبُ مجتهدٌ» (masculine singular) and «الطالباتُ مجتهداتٌ» (feminine plural).", "body_ar": "يطابق الخبرُ المبتدأَ في التذكير والتأنيث والعدد: «الطالبُ مجتهدٌ» (مذكر مفرد) و«الطالباتُ مجتهداتٌ» (مؤنث جمع)."},
            {"title_en": "Build your own", "title_ar": "كوّن جملتك", "body_en": "Pick a noun you love and describe it: «السماءُ صافيةٌ». Congratulations, you just built a nominal sentence in Arabic!", "body_ar": "اختر اسمًا تحبه وصفه: «السماءُ صافيةٌ». مبروك، لقد كوّنتَ للتو جملة اسمية صحيحة!"},
        ],
    },
    {
        "lesson_id": "les_macro",
        "type": "book",
        "level": "university",
        "subject": "Economics",
        "title_en": "Introduction to Macroeconomics",
        "title_ar": "مقدمة في الاقتصاد الكلي",
        "description_en": "GDP, inflation and unemployment: the three dials on every economy's dashboard.",
        "description_ar": "الناتج المحلي الإجمالي والتضخم والبطالة: ثلاثة مقاييس على لوحة قيادة كل اقتصاد.",
        "thumbnail_url": IMG_STUDY,
        "book_pages": [
            {"title_en": "Thinking like an economist", "title_ar": "التفكير كاقتصادي", "body_en": "Macroeconomics looks at the whole forest, not single trees: total output, total employment and the general price level.", "body_ar": "ينظر علم الاقتصاد الكلي إلى الغابة كلها لا إلى شجرة واحدة: إجمالي الناتج، وإجمالي العمالة، والمستوى العام للأسعار."},
            {"title_en": "GDP: the economy's ruler", "title_ar": "الناتج المحلي: مسطرة الاقتصاد", "body_en": "GDP measures the value of all final goods and services produced in a country in one year. Rising GDP usually means more jobs and income.", "body_ar": "يقيس الناتج المحلي الإجمالي قيمة كل السلع والخدمات النهائية المنتَجة في بلد خلال سنة. ارتفاع الناتج يعني عادة المزيد من الوظائف والدخل."},
            {"title_en": "Inflation and unemployment", "title_ar": "التضخم والبطالة", "body_en": "Inflation is when money buys less than it used to; unemployment is when people who want work cannot find it. Policy makers try to keep both low at once.", "body_ar": "التضخم هو أن تصبح قيمة النقود أقل مما كانت، والبطالة ألا يجد الراغبون في العمل فرصًا. يحاول صناع السياسة إبقاء الاثنين منخفضين معًا."},
        ],
    },
    {
        "lesson_id": "les_fractions_video",
        "type": "video",
        "level": "school",
        "subject": "Math",
        "title_en": "Fractions Made Easy (Video)",
        "title_ar": "الكسور بسهولة (فيديو)",
        "description_en": "A visual walk through halves, thirds and quarters — see fractions before you calculate them.",
        "description_ar": "جولة مرئية في الأنصاف والأثلاث والأرباع — شاهد الكسور قبل أن تحسبها.",
        "thumbnail_url": IMG_DESK,
        "video_url": "https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/ForBiggerJoyrides.mp4",
    },
    {
        "lesson_id": "les_python_video",
        "type": "video",
        "level": "university",
        "subject": "Computer Science",
        "title_en": "Introduction to Programming with Python (Video)",
        "title_ar": "مقدمة في البرمجة بلغة بايثون (فيديو)",
        "description_en": "Variables, loops and functions: your first hour of programming, explained calmly and clearly.",
        "description_ar": "المتغيرات والحلقات والدوال: ساعتك الأولى في البرمجة، مشروحة بهدوء ووضوح.",
        "thumbnail_url": IMG_STUDY,
        "video_url": "https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/ForBiggerBlazes.mp4",
    },
    {
        "lesson_id": "les_water_cycle",
        "type": "presentation",
        "level": "school",
        "subject": "Science",
        "title_en": "The Water Cycle",
        "title_ar": "دورة الماء في الطبيعة",
        "description_en": "From puddle to cloud to rain: the endless journey of a water droplet in five slides.",
        "description_ar": "من البركة إلى السحابة إلى المطر: رحلة قطرة ماء التي لا تنتهي في خمس شرائح.",
        "thumbnail_url": IMG_LIBRARY,
        "slides": [
            {"title_en": "Evaporation", "title_ar": "التبخر", "body_en": "The sun heats rivers, lakes and seas. Water rises as invisible vapour into the sky.", "body_ar": "تُسخّن الشمس الأنهار والبحيرات والبحار، فيرتفع الماء كبخار غير مرئي نحو السماء."},
            {"title_en": "Condensation", "title_ar": "التكاثف", "body_en": "High up, the air is cold. Vapour cools down and turns into tiny droplets that form clouds.", "body_ar": "في الأعالي يكون الهواء باردًا، فيبرد البخار ويتحول إلى قطرات صغيرة تشكل السحب."},
            {"title_en": "Precipitation", "title_ar": "التهطال", "body_en": "When droplets grow heavy, they fall as rain, snow or hail back to the earth.", "body_ar": "عندما تثقل القطرات، تسقط مطرًا أو ثلجًا أو بَرَدًا عائدة إلى الأرض."},
            {"title_en": "Collection", "title_ar": "التجمع", "body_en": "Water collects in rivers, lakes and underground. Some of it returns to the sea, ready to rise again.", "body_ar": "يتجمع الماء في الأنهار والبحيرات وباطن الأرض، ويعود بعضه إلى البحر ليشرع في الارتفاع من جديد."},
            {"title_en": "The cycle never stops", "title_ar": "الدورة لا تتوقف", "body_en": "The same drop has been through this cycle for billions of years. The water you drank today may have been rain on a dinosaur!", "body_ar": "لقد مرت القطرة نفسها بهذه الدورة منذ مليارات السنين. الماء الذي شربته اليوم ربما كان مطرًا في زمن الديناصورات!"},
        ],
    },
    {
        "lesson_id": "les_essay_writing",
        "type": "presentation",
        "level": "university",
        "subject": "English",
        "title_en": "Academic Essay Writing",
        "title_ar": "كتابة المقال الأكاديمي",
        "description_en": "Structure your ideas: thesis, paragraphs, evidence and a conclusion that lands.",
        "description_ar": "نظّم أفكارك: الأطروحة والفقرات والأدلة وخاتمة قوية.",
        "thumbnail_url": IMG_LIBRARY,
        "slides": [
            {"title_en": "The thesis", "title_ar": "الأطروحة", "body_en": "One sentence that states your position and previews your argument. If you cannot say it in one sentence, you are not ready to write.", "body_ar": "جملة واحدة تذكر موقفك وتلمّح إلى حججك. إن لم تستطع قولها في جملة واحدة فأنت غير مستعد للكتابة."},
            {"title_en": "Paragraph recipe", "title_ar": "وصفة الفقرة", "body_en": "Topic sentence → evidence → analysis → link back to the thesis. Repeat for every body paragraph.", "body_ar": "جملة الموضوع ← الدليل ← التحليل ← الربط بالأطروحة. كرر ذلك في كل فقرة."},
            {"title_en": "Evidence beats opinion", "title_ar": "الدليل يتفوق على الرأي", "body_en": "Every claim needs support: data, quotations or examples. An essay without evidence is a diary without facts.", "body_ar": "كل ادعاء يحتاج دعمًا: بيانات أو اقتباسات أو أمثلة. المقال بلا أدلة مذكرات بلا حقائق."},
            {"title_en": "The conclusion", "title_ar": "الخاتمة", "body_en": "Restate the thesis in new words, summarise your strongest point, and end with one memorable idea. No new arguments here.", "body_ar": "أعد صياغة الأطروحة بكلمات جديدة، ولخّص أقوى نقطة، واختم بفكرة لا تُنسى. دون حجج جديدة هنا."},
            {"title_en": "Edit ruthlessly", "title_ar": "راجع بلا رحمة", "body_en": "Read aloud, cut every sentence you can live without, and check one thing at a time: grammar, then flow, then formatting.", "body_ar": "اقرأ بصوت عالٍ، واحذف كل جملة تستغني عنها، وافحص شيئًا واحدًا في كل مرة: القواعد ثم السلاسة ثم التنسيق."},
        ],
    },
]

QUIZZES = [
    {
        "quiz_id": "quiz_algebra",
        "title_en": "Algebra Basics",
        "title_ar": "أساسيات الجبر",
        "level": "school",
        "subject": "Math",
        "lesson_id": "les_algebra",
        "questions": [
            {"question_id": "q1", "prompt_en": "What is the value of x in: x + 3 = 7?", "prompt_ar": "ما قيمة س في المعادلة: س + ٣ = ٧؟", "options_en": ["3", "4", "7", "10"], "options_ar": ["٣", "٤", "٧", "١٠"], "correct_index": 1, "explanation_en": "Subtract 3 from both sides: x = 4.", "explanation_ar": "اطرح ٣ من الطرفين فيصبح: س = ٤."},
            {"question_id": "q2", "prompt_en": "In the expression 2x + 5, what is the coefficient of x?", "prompt_ar": "في التعبير ٢س + ٥، ما هو معامل س؟", "options_en": ["2", "5", "2x", "7"], "options_ar": ["٢", "٥", "٢س", "٧"], "correct_index": 0, "explanation_en": "The coefficient is the number multiplying the variable: 2.", "explanation_ar": "المعامل هو الرقم المضروب في المتغير: ٢."},
            {"question_id": "q3", "prompt_en": "Solve: 2x = 10", "prompt_ar": "حل المعادلة: ٢س = ١٠", "options_en": ["x = 2", "x = 5", "x = 12", "x = 20"], "options_ar": ["س = ٢", "س = ٥", "س = ١٢", "س = ٢٠"], "correct_index": 1, "explanation_en": "Divide both sides by 2: x = 5.", "explanation_ar": "اقسم الطرفين على ٢: س = ٥."},
            {"question_id": "q4", "prompt_en": "Which equation matches the sentence: 'a number tripled equals 12'?", "prompt_ar": "أي معادلة تمثل الجملة: «عدد مضروب في ثلاثة يساوي ١٢»؟", "options_en": ["x + 3 = 12", "3x = 12", "x / 3 = 12", "x - 3 = 12"], "options_ar": ["س + ٣ = ١٢", "٣س = ١٢", "س ÷ ٣ = ١٢", "س - ٣ = ١٢"], "correct_index": 1, "explanation_en": "Tripled means multiplied by 3: 3x = 12.", "explanation_ar": "«مضروب في ثلاثة» تعني الضرب في ٣: ٣س = ١٢."},
        ],
    },
    {
        "quiz_id": "quiz_photosynthesis",
        "title_en": "Photosynthesis Quiz",
        "title_ar": "اختبار التركيب الضوئي",
        "level": "school",
        "subject": "Science",
        "lesson_id": "les_photosynthesis",
        "questions": [
            {"question_id": "q1", "prompt_en": "Which gas do plants release during photosynthesis?", "prompt_ar": "أي غاز تُطلقه النباتات أثناء التركيب الضوئي؟", "options_en": ["Carbon dioxide", "Oxygen", "Nitrogen", "Hydrogen"], "options_ar": ["ثاني أكسيد الكربون", "الأكسجين", "النيتروجين", "الهيدروجين"], "correct_index": 1, "explanation_en": "Plants release oxygen as a by-product.", "explanation_ar": "تُطلق النباتات الأكسجين كناتج ثانوي."},
            {"question_id": "q2", "prompt_en": "What pigment captures sunlight in leaves?", "prompt_ar": "ما الصبغة التي تلتقط ضوء الشمس في الأوراق؟", "options_en": ["Melanin", "Chlorophyll", "Haemoglobin", "Keratin"], "options_ar": ["الميلانين", "الكلوروفيل", "الهيموغلوبين", "الكيراتين"], "correct_index": 1, "explanation_en": "Chlorophyll is the green pigment that captures light.", "explanation_ar": "الكلوروفيل هو الصبغة الخضراء التي تلتقط الضوء."},
            {"question_id": "q3", "prompt_en": "Which ingredient does NOT come from the air?", "prompt_ar": "أي مكوّن لا يأتي من الهواء؟", "options_en": ["Carbon dioxide", "Water", "Oxygen", "Nitrogen"], "options_ar": ["ثاني أكسيد الكربون", "الماء", "الأكسجين", "النيتروجين"], "correct_index": 1, "explanation_en": "Water is absorbed from the soil by the roots.", "explanation_ar": "يمتص النبات الماء من التربة بواسطة الجذور."},
            {"question_id": "q4", "prompt_en": "Plants make their food in the form of…", "prompt_ar": "تصنع النباتات غذاءها على شكل…", "options_en": ["Protein", "Sugar", "Salt", "Fat"], "options_ar": ["بروتين", "سكر", "ملح", "دهون"], "correct_index": 1, "explanation_en": "Photosynthesis produces glucose (a sugar).", "explanation_ar": "ينتج التركيب الضوئي الجلوكوز (سكرًا)."},
        ],
    },
    {
        "quiz_id": "quiz_arabic",
        "title_en": "اللغة العربية: الجملة الاسمية",
        "title_ar": "اللغة العربية: الجملة الاسمية",
        "level": "school",
        "subject": "Arabic",
        "lesson_id": "les_arabic_sentence",
        "questions": [
            {"question_id": "q1", "prompt_en": "In «العلمُ نورٌ», what is the subject (مبتدأ)?", "prompt_ar": "في «العلمُ نورٌ»، ما هو المبتدأ؟", "options_en": ["العلم", "نور", "في", "لا يوجد"], "options_ar": ["العلم", "نور", "في", "لا يوجد"], "correct_index": 0, "explanation_en": "المبتدأ هو أول ركن في الجملة الاسمية: العلم.", "explanation_ar": "المبتدأ هو أول ركن في الجملة الاسمية: «العلم»."},
            {"question_id": "q2", "prompt_en": "In «العلمُ نورٌ», what is the predicate (خبر)?", "prompt_ar": "في «العلمُ نورٌ»، ما هو الخبر؟", "options_en": ["العلم", "نور", "لا يوجد", "العلم والنور"], "options_ar": ["العلم", "نور", "لا يوجد", "العلم والنور"], "correct_index": 1, "explanation_en": "الخبر هو «نور» لأنه يخبرنا عن المبتدأ.", "explanation_ar": "الخبر هو «نور» لأنه يخبرنا عن المبتدأ."},
            {"question_id": "q3", "prompt_en": "Which sentence is a correct nominal sentence?", "prompt_ar": "أي جملة تعتبر جملة اسمية صحيحة؟", "options_en": ["اكتب الدرسَ", "السماءُ صافيةٌ", "هل فهمتَ؟", "ما أجملَ العلمَ!"], "options_ar": ["اكتب الدرسَ", "السماءُ صافيةٌ", "هل فهمتَ؟", "ما أجملَ العلمَ!"], "correct_index": 1, "explanation_en": "«السماءُ صافيةٌ» تبدأ باسم وتتكون من مبتدأ وخبر.", "explanation_ar": "«السماءُ صافيةٌ» تبدأ باسم وتتكون من مبتدأ وخبر."},
            {"question_id": "q4", "prompt_en": "The predicate matches the subject in…", "prompt_ar": "يطابق الخبرُ المبتدأَ في…", "options_en": ["العدد والتذكير والتأنيث", "الحركة الأخيرة فقط", "عدد الحروف", "لا شيء مما ذكر"], "options_ar": ["العدد والتذكير والتأنيث", "الحركة الأخيرة فقط", "عدد الحروف", "لا شيء مما ذكر"], "correct_index": 0, "explanation_en": "المطابقة تشمل العدد والتذكير والتأنيث.", "explanation_ar": "المطابقة تشمل العدد والتذكير والتأنيث."},
        ],
    },
    {
        "quiz_id": "quiz_python",
        "title_en": "Python Programming Basics",
        "title_ar": "أساسيات برمجة بايثون",
        "level": "university",
        "subject": "Computer Science",
        "lesson_id": "les_python_video",
        "questions": [
            {"question_id": "q1", "prompt_en": "Which keyword defines a function in Python?", "prompt_ar": "أي كلمة مفتاحية تُعرّف دالة في بايثون؟", "options_en": ["func", "def", "function", "define"], "options_ar": ["func", "def", "function", "define"], "correct_index": 1, "explanation_en": "Functions are defined with def.", "explanation_ar": "تُعرَّف الدوال بالكلمة def."},
            {"question_id": "q2", "prompt_en": "What does this loop print? for i in range(3): print(i)", "prompt_ar": "ماذا يطبع هذا الكود؟ for i in range(3): print(i)", "options_en": ["1 2 3", "0 1 2", "0 1 2 3", "Nothing"], "options_ar": ["1 2 3", "0 1 2", "0 1 2 3", "لا شيء"], "correct_index": 1, "explanation_en": "range(3) starts at 0 and stops before 3.", "explanation_ar": "الدالة range(3) تبدأ من ٠ وتتوقف قبل ٣."},
            {"question_id": "q3", "prompt_en": "Which data type stores True or False?", "prompt_ar": "أي نوع بيانات يخزن صحيح أو خطأ؟", "options_en": ["int", "str", "bool", "list"], "options_ar": ["int", "str", "bool", "list"], "correct_index": 2, "explanation_en": "bool stores True/False values.", "explanation_ar": "النوع bool يخزن القيم الصحيحة والخطأ."},
            {"question_id": "q4", "prompt_en": "How do you write a comment in Python?", "prompt_ar": "كيف تكتب تعليقًا في بايثون؟", "options_en": ["// comment", "# comment", "<!-- comment -->", "/* comment */"], "options_ar": ["// تعليق", "# تعليق", "<!-- تعليق -->", "/* تعليق */"], "correct_index": 1, "explanation_en": "Python comments start with #.", "explanation_ar": "تبدأ التعليقات في بايثون بالرمز #."},
        ],
    },
]

PHRASES = [
    {"phrase_id": "ph_en_1", "lang": "en", "level": "school", "text_en": "I would like to improve my English pronunciation", "text_ar": "أريد تحسين لفظي للغة الإنجليزية", "hint_en": "Say it slowly and clearly: I would like to im-prove my Eng-lish pro-nun-ci-a-tion.", "hint_ar": "قل الجملة ببطء ووضوح: I would like to improve my English pronunciation."},
    {"phrase_id": "ph_en_2", "lang": "en", "level": "school", "text_en": "How can I solve this equation step by step", "text_ar": "كيف أحل هذه المعادلة خطوة بخطوة", "hint_en": "Watch the th in 'this' — put your tongue between your teeth.", "hint_ar": "انتبه لنطق th في كلمة this — ضع لسانك بين أسنانك."},
    {"phrase_id": "ph_en_3", "lang": "en", "level": "university", "text_en": "She sells seashells by the seashore", "text_ar": "هي تبيع الأصداف بجانب الشاطئ", "hint_en": "A classic tongue twister: practise the sh and s sounds separately first.", "hint_ar": "جملة صعبة كلاسيكية: تدرّب على صوتي sh و s كلٍّ على حدة أولًا."},
    {"phrase_id": "ph_ar_1", "lang": "ar", "level": "school", "text_en": "Knowledge is light and ignorance is darkness", "text_ar": "العلم نور والجهل ظلام", "hint_en": "Pronounce «نور» with a light r at the end.", "hint_ar": "انطق كلمة «نور» براء خفيفة في النهاية."},
    {"phrase_id": "ph_ar_2", "lang": "ar", "level": "school", "text_en": "He who strives finds, and he who plants harvests", "text_ar": "من جدّ وجد ومن زرع حصد", "hint_en": "This proverb rhymes: جدّ وجد، زرع حصد. Keep the rhythm.", "hint_ar": "هذا المثل مقفّى: جدّ وجد، زرع حصد. حافظ على الإيقاع."},
    {"phrase_id": "ph_ar_3", "lang": "ar", "level": "university", "text_en": "Seeking knowledge is a duty for everyone", "text_ar": "طلب العلم فريضة على كل مسلم", "hint_en": "Make the emphatic ف in «فريضة» strong and full.", "hint_ar": "اجعل صوت الفاء المفخّمة في «فريضة» قويًا وواضحًا."},
]

NOTIFICATIONS = [
    {
        "notif_id": "ntf_welcome",
        "type": "system",
        "title_en": "Welcome to StudentHub! 🎉",
        "title_ar": "مرحبًا بك في ستودنت هب! 🎉",
        "body_en": "Start with a lesson or say hello to your AI tutor. Your learning journey begins now.",
        "body_ar": "ابدأ بدرس أو حيّ معلّمك الذكي. رحلة تعلمك تبدأ الآن.",
    },
    {
        "notif_id": "ntf_new_lesson",
        "type": "lesson",
        "title_en": "New lesson: The Water Cycle",
        "title_ar": "درس جديد: دورة الماء في الطبيعة",
        "body_en": "A fresh presentation about the water cycle is waiting for you in the library.",
        "body_ar": "عرض تقديمي جديد عن دورة الماء ينتظرك في المكتبة.",
    },
    {
        "notif_id": "ntf_quiz",
        "type": "quiz",
        "title_en": "Challenge: Algebra Basics quiz",
        "title_ar": "تحدٍّ: اختبار أساسيات الجبر",
        "body_en": "How many can you get right? Try the Algebra Basics quiz and earn points.",
        "body_ar": "كم سؤالًا ستجيب عنه بشكل صحيح؟ جرّب اختبار أساسيات الجبر واكسب النقاط.",
    },
]


async def seed(db: AsyncIOMotorDatabase) -> None:
    if await db.users.count_documents({}) > 0:
        return

    now = utcnow().replace(tzinfo=timezone.utc)

    users = []
    admin_email = os.getenv("ADMIN_EMAIL", "").strip()
    admin_password = os.getenv("ADMIN_PASSWORD")
    if admin_email and admin_password:
        users.append(UserDoc(
            user_id="admin_001",
            name="StudentHub Admin",
            email=admin_email.lower(),
            password_hash=bcrypt.hashpw(admin_password.encode("utf-8"), bcrypt.gensalt()).decode("utf-8"),
            role="admin",
            level="university",
            created_at=now,
        ))
    if os.getenv("SEED_DEMO", "").strip().lower() == "true":
        users.append(UserDoc(
            user_id="student_demo",
            name="Demo Student",
            email="student@demo.com",
            password_hash=None,
            role="student",
            level="school",
            created_at=now,
        ))
    for u in users:
        await db.users.insert_one(u.to_mongo())

    if await db.lessons.count_documents({}) > 0:
        return

    for lesson in LESSONS:
        await db.lessons.insert_one({**lesson, "published": True, "created_at": now})

    for quiz in QUIZZES:
        await db.quizzes.insert_one(QuizDoc(**quiz, published=True, created_at=now).to_mongo())

    for phrase in PHRASES:
        await db.pronunciation_phrases.insert_one(PhraseDoc(**phrase).to_mongo())

    for notif in NOTIFICATIONS:
        await db.notifications.insert_one({**notif, "user_id": None, "read_by": [], "created_at": now})
