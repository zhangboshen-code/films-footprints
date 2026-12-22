// Replace these records with the creator's own media. Paths are relative to index.html.
// Optional fields (for example sampleLabel, credit or email) can be left empty.
window.STUDIO_CONTENT = {
  films: [
    {
      title: "blue", kind: "AI 剧情短片", runtime: "09:57",
      pack: "blue", featured: true, folioTitle: "《blue》", ratio: "16/9",
      poster: "assets/gallery/blue.webp", offline: "../source/blue-original.mp4",
      stream: "assets/gallery/blue/film.m3u8", masterLabel: "1440p",
      original: ["localhost", "127.0.0.1"].includes(location.hostname)
        ? "assets/gallery/blue-original.mp4" : null,
      author: "编剧、导演、剪辑　张博深",
      description: "悠太一直觉得自己喜欢独处。写《blue》时，我想知道，如果有个人连他在桥下喂猫的琐事都愿意听，他会有多少话想说？",
      productionNotes: [
        {
          heading: "从一道课堂作业写起", seconds: 85,
          text: "老师让大家选一个熟悉的地方，讲一件光看地图看不出来的事。悠太没听清，蓝转过身，把题目又讲了一遍。我喜欢这个开场，因为同一道题，让蓝有理由先开口，也让悠太有机会带她去看只有自己知道的地方。"
        },
        {
          heading: "桥下的三只猫", seconds: 182,
          text: "悠太记得哪只猫平时抢着吃第一口，蓝却先注意到它的左眼睁不开。我想让两个人各自看见一件对方没发现的事。等医护人员把猫接走，镜头跟着进了猫箱。隔着一层网，刚认识的两个人第一次像一对配合很久的朋友。"
        },
        {
          heading: "人物和镜头怎么接起来", seconds: 226,
          text: "前期我用 ChatGPT 反复推敲对白和分镜，用 Midjourney 确定人物造型。教室、桥下和动物医院这几场，我在 Flova AI 里按 Seedance 2.5 的参考图流程拆镜。从桥下切进猫箱之前，我得先在分镜里交代清楚猫的位置、箱口的朝向和两个人的站位。选镜头时，我会连着看前一条的最后几帧和后一条的开头，检查他们的视线还能不能落在那只猫身上。"
        },
        {
          heading: "海报上多出来的那颗星", seconds: 340,
          text: "蓝说猎户座的腰带有三颗星，悠太数出了四颗。多出来的那颗，是一片雪。拍这场戏时，我最想留住的是两次错开的目光。先是她看雪，他看她，等他终于仰起头，她又转过来看他。海报保留了前一个瞬间，卡包背面把两个瞬间放在了一起。"
        },
        {
          heading: "为什么又问起了蜂蜜", seconds: 355,
          text: "他们跑下楼之前，姜茶的做法只讲到一半。聊完星星，悠太忽然又问蜂蜜该放多少。剪这一段时，我特意让话题绕了个远，再落回那一小勺蜂蜜。和一个人熟起来，大概就是隔了这么久，半句话也接得上。"
        },
        {
          heading: "多问一句，人物就变了", seconds: 376,
          text: "陌生人问去车站的路，悠太指完方向，本来已经可以走了。我让他迟疑了一下，又主动问对方买票没有。直到帮人买完票，他才回头问蓝，自己的英语说对了没有。开头连自我介绍都会停顿的那个人，这次先顾上了别人。"
        },
        {
          heading: "操场上换一次视角", seconds: 477, spoiler: true,
          text: "同学喊出「你对着手机说什么呢？」之前，我们一直跟着悠太看蓝。我给自己定了两条规矩，其他人从不回应她，她也不移动现实里的东西。等同学喊他，我才把视角交给旁人。观众这时看到的，是悠太和手机里的 AI 在说话。"
        },
        {
          heading: "蓝的名字该怎么念", seconds: 489, spoiler: true,
          text: "日语里，蓝的名字「藍」读作「あい」，写成罗马字正好是 ai。录「多亏了蓝，我真的变了不少呢」这句内心旁白时，我在声音稿里特意标明，把名字和后面的助词一口气念过去。悠太已经知道自己变了。念到「ずいぶん」时，我才想让他的声音里带出一点笑意，像是连他自己也没想到，会变这么多。"
        },
        {
          heading: "同一张餐桌，拍两次", seconds: 495, spoiler: true,
          text: "做餐厅这场，我先画黑白平面图，定好两人的座位、窗户和视线，再做光色。第一次从蓝的位置看悠太夹起玉子烧，切到两人同框时，桌上其实只有他的一份定食。第二次从同一个动作进入，机位一换，对面空了。海边也是一样，原来蓝坐着的地方，立着一部手机。",
          pairs: [
            [{seconds:265,alt:"窗边，蓝坐在悠太对面"}, {seconds:500,alt:"窗边的同一份定食和空座"}],
            [{seconds:272,alt:"蓝坐在岸上看悠太游泳"}, {seconds:506,alt:"沙滩上的手机，远处是悠太"}]
          ]
        },
        {
          heading: "把最后一句留给悠太", seconds: 542, spoiler: true,
          text: "最早的工作片名叫《今天你带路》。到最后，是悠太先约了同学打雪仗。有人在远处喊他，他应了一声「来了」，回到房间却还有话想告诉蓝。我把片尾署名压在他看着手机的长镜头上，留下他从眼里含着泪到慢慢笑起来的过程。「我好像……还挺喜欢说话的。」这是我写这部片子最想听他说出来的一句。"
        }
      ]
    },
    {
      title: "第一张自拍", originalTitle: "The First Selfie", kind: "AI 喜剧短片", runtime: "01:13",
      pack: "selfie", folioTitle: "《第一张自拍》", ratio: "16/9",
      poster: "assets/gallery/selfie.webp", offline: "../source/selfie-original.mp4",
      file: "assets/gallery/selfie.mp4", original: ["localhost", "127.0.0.1"].includes(location.hostname)
        ? "assets/gallery/selfie-original.mp4" : null,
      productionNotes: [
        {text: "1839 年，费城。科尼利厄斯想给自己拍张照。今天抬手就能完成的事，他得先取下镜头盖，赶到相机前，再一动不动地等上好几分钟。"},
        {text: "我从那张有些偏的自画像往回写，把工坊、庭院、等待和看照片拆成四段、二十二个镜头来设计。先用场景参考图确定机位和光线，再用钟表、飞鸟和额角的汗交代时间。工友嫌他拍偏了，他只回了一句“相机后头又没人”。"}
      ]
    },
    {
      title: "金边B面", originalTitle: "Phnom Penh • Side B", kind: "AI 音乐短片", runtime: "01:35",
      pack: "sideb", folioTitle: "《金边B面》", ratio: "16/9",
      poster: "assets/gallery/sideb.webp", offline: "../source/sideb-original.mp4",
      file: "assets/gallery/sideb.mp4", original: ["localhost", "127.0.0.1"].includes(location.hostname)
        ? "assets/gallery/sideb-original.mp4" : null,
      productionNotes: [
        {text: "一张旧唱片，怎么把人带回一座城？我让唱片店里的手拧动功放，下一秒，调音量的手已经落在上世纪六十年代末金边街头的一辆车里。"},
        {text: "我先用 Blender 做了两段各三十秒的白模预演，在街上试走跟车、跟人的路线，在酒吧里试拍从舞台退到桌边的距离，再用 Flova 分段制作。台上还在唱，台下的时间却越走越快。我想让人先记住这一桌朋友的样子，再看见他们空下来的座位。"}
      ]
    },
    {
      title: "再写一题", originalTitle: "One More Question", kind: "代码动画", runtime: "01:45",
      pack: "one-more", ratio: "16/9",
      file: "assets/gallery/one-more.mp4", poster: "assets/gallery/one-more.jpg",
      original: ["localhost", "127.0.0.1"].includes(location.hostname)
        ? "assets/gallery/one-more-original/master.m3u8" : null,
      folioTitle: "《再写一题》",
      productionNotes: [
        {
          heading: "选题洞察",
          text: "我想借考研季，讲一种没考过研的人也懂的焦虑。被人看低以后，最怕自己拼尽全力，最后却证明对方说得对。"
        },
        {
          heading: "海报策略",
          text: "我把亲戚那句“考不上的”放上海报，藏起录取结果。我希望观众点开时，心里憋着一句“凭什么”。"
        },
        {
          heading: "视觉创意", timing: "01:09",
          text: "我用代码让笔下的横线延伸成山脊，把书和试卷垒成雪坡。曾经压在他身上的重量，变成了他脚下的高度。"
        },
        {
          heading: "情绪爆点", timing: "01:19 – 01:25",
          text: "我把高潮留给他起身的那一秒。摔倒时，音乐骤然退远，亲戚的嘲讽、女孩的拒绝、室友的劝退逐格闪回。近六秒后，他撑起身，音乐恢复清晰。再迈一步，就是书桌前的“再写一题”。"
        }
      ]
    },
    {
      title: "把月亮送给你", originalTitle: "A Moon for You", kind: "AIGC 短片", runtime: "04:19",
      pack: "moon", ratio: "16/9", folioTitle: "《把月亮送给你》",
      poster: "assets/gallery/moon.webp", offline: "../source/portable/moon.mp4",
      stream: "assets/gallery/moon/film.m3u8",
      original: ["localhost", "127.0.0.1"].includes(location.hostname)
        ? "assets/gallery/moon-original.mp4" : null,
      productionNotes: [
        {
          text: "我先用 GPT Image 制作角色和场景参考图，再按分镜在 LibTV 上用 Seedance 2.0 生成视频。每段 4 到 12 秒，最后由我挑选镜头、剪辑并处理声音。"
        },
        {
          text: "故事讲的是中秋夜，一个小女孩等爸爸送完货回家。货车过桥时，我让远处的满月和车厢顶对齐，像是爸爸把月亮运了回来。我用九格分镜设计了这段转场，让桥面、货车和城市依次变成女孩的蜡笔画。"
        }
      ]
    },
    {
      title: "Milo", kind: "AIGC 短片", runtime: "02:23",
      pack: "milo", ratio: "16/9", folioTitle: "《Milo》",
      poster: "assets/gallery/milo.webp", offline: "../source/portable/milo.mp4",
      stream: "assets/gallery/milo/film.m3u8",
      original: ["localhost", "127.0.0.1"].includes(location.hostname)
        ? "assets/gallery/milo-original.mp4" : null,
      productionNotes: [
        {
          text: "我用 Seedance 2.0 生成视频。主角被吸进电脑时，我把三维角色切换成二维漫画形象，等他穿过数据隧道落进城市，再切回三维动画。"
        },
        {
          text: "我把等 AI 生成视频的几分钟拍成了一次冒险。主角坐上接驳车，穿过一座忙碌的城市，在图像站与 Milo 会合。一句提示词被拆成几个包裹，送上传送带。到了图像车间，主体、背景、风格和光线再一层层拼成画面。"
        }
      ]
    },
    {
      title: "天堂电影院", originalTitle: "The Afterlife Projectionist", kind: "AIGC 动画预告片",
      pack: "paradise", runtime: "03:45", ratio: "16/9", edition: "预告片", folioTitle: "《天堂电影院》",
      poster: "assets/gallery/paradise.webp", offline: "../source/paradise-original.mp4",
      stream: "assets/gallery/paradise/film.m3u8",
      original: ["localhost", "127.0.0.1"].includes(location.hostname)
        ? "assets/gallery/paradise-original.mp4" : null,
      productionNotes: [
        {
          text: "“爸爸，人死后会去哪儿？”我从女儿睡前的这句提问出发，想象了一家放映每个人一生的电影院。消防员伊森在银幕上看见女儿还在等他回家，突然决定逃出放映厅。"
        },
        {
          text: "我在 LibTV 上用 Seedance 2.0 生成画面，再用剪映剪成这支预告片。心电图拉成直线，片名从线上浮现。回忆里加了胶片抖动、漏光和过卷声。最后，镜头停在伊森的手上，把他能否醒来的悬念留给观众。"
        }
      ]
    },
    {
      title: "只招一人", originalTitle: "One Job", kind: "求职默剧", runtime: "01:41",
      pack: "job", folioTitle: "《只招一人》", ratio: "16/9",
      poster: "assets/gallery/job.webp", offline: "../source/job-original.mp4",
      file: "assets/gallery/job.mp4", original: ["localhost", "127.0.0.1"].includes(location.hostname)
        ? "assets/gallery/job-original.mp4" : null,
      productionNotes: [
        {text: "1934 年的芝加哥，一个职位，两位求职者。一个举起毕业证，另一个马上摊开工作经历。谁都怕输给对方，观众却先知道了那扇门里的秘密。"},
        {text: "我在 Flova 分段制作黑白默剧，把台词做成插入画面的字卡。两个人要隔半拍才跟着举纸，纸沿恰好遮住嘴。开场他们拿纸互相比，到了街角，同样的构图，手里已经换成了求职牌。"}
      ]
    }
  ],
  trips: [
    {
      title: "多洛米蒂山区", place: "意大利", sampleLabel: "示例相册",
      photos: [
        {title: "布莱埃斯湖", image: "assets/gallery/italy-1.webp", thumb: "assets/gallery/italy-1-thumb.webp",
         alt: "布莱埃斯湖的蓝绿色湖水、松林与背后的山峰", caption: "目光沿着湖岸的树线，落在山谷深处。",
         credit: "Luca Bravo", source: "https://unsplash.com/photos/WeFDiEDModQ"},
        {title: "索拉皮斯的秋林", image: "assets/gallery/italy-2.webp", thumb: "assets/gallery/italy-2-thumb.webp",
         alt: "深绿色山林间，金黄色落叶松在山坡上交错排列", caption: "在金黄的树冠之间，留出几块深色，让山坡有了起伏。",
         credit: "Luca Bravo", source: "https://unsplash.com/photos/A-fubu9QJxE"},
        {title: "Giau 山口", image: "assets/gallery/italy-3.webp", thumb: "assets/gallery/italy-3-thumb.webp",
         alt: "粉橙色天空下，山口的岩峰与低矮草坡层层叠起", caption: "天光停在山脊上，近处的草坡已经暗了下来。",
         credit: "Luca Bravo", source: "https://unsplash.com/photos/8Nql6oVT_1A"}
      ]
    },
    {
      title: "威尼斯", place: "意大利", sampleLabel: "示例相册",
      photos: [
        {title: "水城薄暮", image: "assets/gallery/italy-4.webp", thumb: "assets/gallery/italy-4-thumb.webp",
         alt: "傍晚的威尼斯水面，贡多拉泊在木桩旁，远处教堂映着暮色", caption: "透过岸边的暗部，看见水、船，和对岸最后一层暖光。",
         credit: "Luca Bravo", source: "https://unsplash.com/photos/UKJev6G45f0"}
      ]
    }
  ],
  contact: {
    resumeImage: "assets/resume/zhang-boshen-resume-cn-hd.png",
    title: "镜头之外", email: "", links: [{title: "\u67e5\u770b\u4e2d\u6587\u7b80\u5386\uff08PDF\uff09", url: "https://zhangboshen-code.github.io/films-footprints/assets/resume/zhang-boshen-resume-cn.pdf"}],
    image: "assets/gallery/afterglow.webp", imageAlt: "沙海与日落中的桥梁遗迹",
    caption: "选自演示片《余温》"
  }
};

