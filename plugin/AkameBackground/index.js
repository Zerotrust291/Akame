(() => {
  // ===== PENGATURAN BAWAAN (bisa diubah dari halaman pengaturan plugin) =====
  const DEFAULT_IMAGE_URL =
    "https://raw.githubusercontent.com/Zerotrust291/Akame/main/assets/2014-07-14-660777.jpeg";
  const DEFAULT_VIDEO_URL =
    "https://raw.githubusercontent.com/Zerotrust291/Akame/main/plugin/AkameBackground/assets/bg-video-audio.mp4";
  const CANDIDATES = [
    "ChannelListFastList", // daftar channel (terbukti jalan)
    "ChannelListPanelBackdrop",
    "GuildChannels",
    "GuildChannelsList",
    "ChannelList",
    "SearchableSettingsList", // layar Settings (terbukti jalan untuk gambar)
    "SettingsList",
    "DCDChatList", // daftar DM / layar Messages (BELUM diuji)
  ];
  const OVERLAYS = [
    ["Ringan (0.30)", 0.3],
    ["Sedang (0.45)", 0.45],
    ["Gelap (0.60)", 0.6],
    ["Sangat gelap (0.75)", 0.75],
  ];
  const PROBE = /channel|guild|sidebar|categor|thread|list|setting|profile|account|video|player|media|chat|dm|message|home|friend|panel|screen|container|stack/i;
  // ========================================================================

  const { before } = vendetta.patcher;
  const { findByProps } = vendetta.metro;
  const { React, ReactNative: RN } = vendetta.metro.common;

  const store = (vendetta.plugin && vendetta.plugin.storage) || {};

  // Link Google Drive biasa -> bentuk unduhan langsung (TIDAK andal untuk streaming)
  const normUrl = (u) => {
    const s = (u || "").trim();
    const m = /drive\.google\.com\/file\/d\/([^/?#]+)/.exec(s);
    return m ? "https://drive.google.com/uc?export=download&id=" + m[1] : s;
  };
  const getImageUrl = () => normUrl(store.imageUrl) || DEFAULT_IMAGE_URL;
  const getVideoUrl = () => normUrl(store.videoUrl) || DEFAULT_VIDEO_URL;
  const videoOn = () => store.video === true; // video hanya untuk layar Settings
  const soundOn = () => store.sound !== false; // suara menyala bila video aktif
  const labelsOn = () => store.labels === true;
  const getOverlay = () => (typeof store.overlay === "number" ? store.overlay : 0.45);
  const getTargets = () => {
    const t = store.targets || {};
    const out = Object.keys(t).filter((k) => t[k]);
    if (store.target && !out.includes(store.target)) out.push(store.target); // versi lama
    return out;
  };

  const mt = vendetta.metro;
  const lookups = {};
  let webViewComp = null;
  let webViewTried = false;
  const findWebView = (force) => {
    if (webViewComp) return webViewComp;
    if (webViewTried && !force) return null;
    webViewTried = true;
    const tries = [
      ["findByName('WebView')", () => mt.findByName && mt.findByName("WebView")],
      ["findByProps('WebView')", () => { const m = mt.findByProps && mt.findByProps("WebView"); return m && (m.WebView || m.default); }],
      ["findByDisplayName('WebView')", () => mt.findByDisplayName && mt.findByDisplayName("WebView")],
    ];
    for (const [label, fn] of tries) {
      try {
        let r = fn();
        if (r && r.default && (typeof r.default === "function" || typeof r.default === "object")) r = r.default;
        lookups[label] = r ? typeof r : "tidak ketemu";
        if (r && (typeof r === "function" || typeof r === "object")) { webViewComp = r; break; }
      } catch (e) {
        lookups[label] = "error";
      }
    }
    return webViewComp;
  };
  const esc = (x) => String(x).replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;");
  const videoHtml = (url, snd) =>
    '<!doctype html><html><head><meta name="viewport" content="width=device-width,initial-scale=1"><style>html,body{margin:0;height:100%;background:#000;overflow:hidden}video{position:fixed;left:0;top:0;width:100%;height:100%;object-fit:cover}</style></head><body><video id="v" src="' +
    esc(url) + '" autoplay loop playsinline ' + (snd ? "" : "muted") +
    '></video><script>var v=document.getElementById("v");v.muted=' + (snd ? "false" : "true") +
    ';var p=v.play();if(p&&p.catch)p.catch(function(){});</script></body></html>';
  const isImageName = (n) => /image/i.test(n || "");
  const getEngine = () => store.engine || "component"; // "component" | "webview"

  const hits = {};
  let imgStatus = "belum diuji";

  const seen = new Set();
  const wrapped = new Map();
  const unpatches = [];
  const videoComps = {}; // komponen video yang BENAR-BENAR pernah dirender Discord
  const videoProps = {};
  let fieldKey = 0;

  const nameOf = (t) =>
    t &&
    (t.displayName ||
      t.name ||
      (t.type && (t.type.displayName || t.type.name)) ||
      (t.render && (t.render.displayName || t.render.name)));

  // Jika video gagal dirender (error JS), tampilkan gambar saja
  class Boundary extends React.Component {
    constructor(p) {
      super(p);
      this.state = { failed: false };
    }
    static getDerivedStateFromError() {
      return { failed: true };
    }
    componentDidCatch(e) {
      console.log("[AkameBG] video gagal", e);
    }
    render() {
      return this.state.failed ? null : this.props.children;
    }
  }

  const Layers = (children, name) => {
    const fill = RN.StyleSheet.absoluteFill;
    const snd = soundOn();
    let videoEl = null;
    if (videoOn() && /settings/i.test(name || "")) {
      if (getEngine() === "webview") {
        const WV = findWebView();
        if (WV) {
          videoEl = React.createElement(
            Boundary,
            null,
            React.createElement(
              RN.View,
              { style: fill, pointerEvents: "none" },
              React.createElement(WV, {
                __akameVid: true,
                source: { html: videoHtml(getVideoUrl(), snd), baseUrl: "https://localhost/" },
                style: [{ flex: 1 }, { backgroundColor: "transparent" }],
                originWhitelist: ["*"],
                javaScriptEnabled: true,
                mediaPlaybackRequiresUserAction: false,
                allowsInlineMediaPlayback: true,
                scrollEnabled: false,
                bounces: false,
                mixedContentMode: "always",
              })
            )
          );
        }
      } else {
        const vn = store.videoName || "";
        const V = !isImageName(vn) ? videoComps[vn] : null;
        if (V) {
          videoEl = React.createElement(
            Boundary,
            null,
            React.createElement(V, {
              __akameVid: true,
              source: { uri: getVideoUrl() },
              style: fill,
              resizeMode: "cover",
              repeat: true,
              loop: true,
              paused: false,
              muted: !snd,
              volume: snd ? 1 : 0,
              playInBackground: false,
              playWhenInactive: false,
            })
          );
        }
      }
    }
    return React.createElement(
      RN.ImageBackground,
      { source: { uri: getImageUrl() }, style: { flex: 1 }, resizeMode: "cover" },
      videoEl,
      React.createElement(
        RN.View,
        { style: { flex: 1, backgroundColor: "rgba(0,0,0," + getOverlay() + ")" } },
        children
      ),
      labelsOn()
        ? React.createElement(
            RN.Text,
            {
              pointerEvents: "none",
              style: { position: "absolute", top: 0, left: 0, zIndex: 99, backgroundColor: "#E5233F", color: "#fff", fontSize: 10, paddingHorizontal: 4 },
            },
            String(name || "")
          )
        : null
    );
  };

  function wrap(Orig, name) {
    if (wrapped.has(Orig)) return wrapped.get(Orig);
    const W = (props) => {
      hits[name] = (hits[name] || 0) + 1;
      return Layers(React.createElement(Orig, { ...props, __akameSkip: true }), name);
    };
    W.displayName = "AkameBG(" + name + ")";
    wrapped.set(Orig, W);
    return W;
  }

  function hook(args) {
    try {
      const type = args[0];
      if (!type || typeof type === "string") return;
      const props = args[1];
      if (props && (props.__akameSkip || props.__akameVid)) return;
      const looksVideo =
        !!props &&
        typeof props === "object" &&
        ("repeat" in props || "controls" in props || "onProgress" in props || "onEnd" in props) &&
        ("source" in props || "uri" in props);
      let name = nameOf(type);
      if (!name && looksVideo) name = "anon-video";
      if (!name) return;
      if (getTargets().includes(name)) {
        args[0] = wrap(type, name);
        return;
      }
      if ((PROBE.test(name) || looksVideo) && !seen.has(name) && seen.size < 400) seen.add(name);
      if ((looksVideo || /video/i.test(name)) && !isImageName(name)) {
        const k = looksVideo && !/video/i.test(name) ? name + " (props)" : name;
        videoComps[k] = type;
        videoProps[k] = Object.keys(props || {}).join(", ");
      }
    } catch (e) {
      console.log("[AkameBG] error", e);
    }
  }

  const Btn = (label, active, onPress) =>
    React.createElement(
      RN.TouchableOpacity,
      {
        key: label,
        onPress,
        style: {
          padding: 12,
          marginBottom: 8,
          borderRadius: 10,
          backgroundColor: active ? "#7B0A8A" : "#2b2b33",
        },
      },
      React.createElement(RN.Text, { style: { color: "#fff" } }, label)
    );
  const Head = (t) =>
    React.createElement(
      RN.Text,
      { key: "h" + t, style: { color: "#E2A6EC", marginTop: 12, marginBottom: 8 } },
      t
    );
  const Note = (t) =>
    React.createElement(RN.Text, { key: "n" + t, style: { color: "#9C7FA8", marginBottom: 8 } }, t);
  const Field = (label, value, onChange) =>
    React.createElement(RN.TextInput, {
      key: label + fieldKey,
      defaultValue: value,
      onChangeText: onChange,
      autoCapitalize: "none",
      autoCorrect: false,
      placeholder: label,
      placeholderTextColor: "#6b6b75",
      style: { color: "#fff", backgroundColor: "#2b2b33", borderRadius: 10, padding: 12, marginBottom: 8 },
    });

  const Settings = () => {
    const [, force] = React.useState(0);
    const rerender = () => force((n) => n + 1);
    React.useEffect(() => {
      const i = setInterval(() => force((n) => n + 1), 1500);
      return () => clearInterval(i);
    }, []);
    const on = getTargets();
    const toggle = (c) => {
      const t = { ...(store.targets || {}) };
      t[c] = !on.includes(c);
      if (store.target === c) store.target = "";
      store.targets = t;
      rerender();
    };
    const others = Array.from(seen)
      .filter((n) => !CANDIDATES.includes(n) && /list|chat|dm|message|home|friend|panel|screen|container|stack/i.test(n))
      .sort()
      .slice(0, 40);
    const vids = Object.keys(videoComps).filter((k) => !isImageName(k)).sort();
    const vn = store.videoName || "";
    return React.createElement(
      RN.ScrollView,
      { style: { flex: 1 }, keyboardShouldPersistTaps: "handled", contentContainerStyle: { padding: 16 } },
      Note("Perubahan berlaku setelah Discord ditutup paksa dan dibuka lagi."),
      Head("Diagnostik"),
      React.createElement(RN.Image, {
        key: "probeimg",
        source: { uri: getImageUrl() },
        style: { width: 72, height: 72, borderRadius: 8, marginBottom: 8, backgroundColor: "#2b2b33" },
        onLoad: () => { imgStatus = "BERHASIL dimuat"; },
        onError: (e) => { imgStatus = "GAGAL dimuat: " + ((e && e.nativeEvent && e.nativeEvent.error) || "tanpa keterangan"); },
      }),
      Note("Gambar: " + imgStatus),
      Note("URL gambar aktif: " + getImageUrl()),
      ...(on.length
        ? on.map((n) => Note((hits[n] ? "OK  " : "0x  ") + n + " dibungkus " + (hits[n] || 0) + " kali sesi ini"))
        : [Note("Tidak ada komponen yang ON.")]),
      Note("Buka layar yang bersangkutan (mis. daftar channel sebuah server), lalu kembali ke halaman ini. Angka 0 berarti komponen itu tidak tertangkap."),
      Head("Komponen yang diberi latar"),
      ...CANDIDATES.map((c) => Btn((on.includes(c) ? "ON  " : "OFF ") + c, on.includes(c), () => toggle(c))),
      Btn("Matikan semua", on.length === 0, () => { store.targets = {}; store.target = ""; rerender(); }),

      Head("Cari komponen sebuah layar"),
      Note("1) Nyalakan label. 2) Nyalakan komponen di daftar bawah. 3) Tutup paksa Discord, buka layar yang dicari (mis. tab Messages). Label merah di pojok kiri atas menunjukkan nama komponen yang menutupi area itu."),
      Btn(labelsOn() ? "Label nama komponen: ON" : "Label nama komponen: OFF", labelsOn(), () => { store.labels = !labelsOn(); rerender(); }),
      Btn("Nyalakan SEMUA komponen di daftar bawah (uji)", false, () => {
        const t = { ...(store.targets || {}) };
        others.forEach((n) => { t[n] = true; });
        store.targets = t;
        rerender();
      }),
      ...others.map((c) => Btn((on.includes(c) ? "ON  " : "OFF ") + c, on.includes(c), () => toggle(c))),

      Head("URL gambar"),
      Field("URL gambar", store.imageUrl || DEFAULT_IMAGE_URL, (v) => { store.imageUrl = v; }),
      Btn("Pulihkan URL gambar bawaan", false, () => { store.imageUrl = ""; fieldKey++; rerender(); }),

      Head("Video di layar Settings (eksperimen)"),
      Note("Video hanya dipasang di komponen yang namanya mengandung 'Settings', di atas gambar. Gambar tetap jadi cadangan. Video hanya tampil bila mesin pemutar tersedia."),
      Btn(videoOn() ? "Video: ON" : "Video: OFF", videoOn(), () => { store.video = !videoOn(); rerender(); }),
      Btn(soundOn() ? "Suara: ON" : "Suara: OFF (dibisukan)", soundOn(), () => { store.sound = !soundOn(); rerender(); }),
      Field("URL video (mp4 langsung)", store.videoUrl || DEFAULT_VIDEO_URL, (v) => { store.videoUrl = v; }),
      Btn("Pulihkan URL video bawaan", false, () => { store.videoUrl = ""; fieldKey++; rerender(); }),
      Head("Mesin pemutar video"),
      Btn("Komponen video Discord (belum ada yang terdeteksi)", getEngine() === "component", () => { store.engine = "component"; rerender(); }),
      Btn("WebView (memutar video HTML5) - eksperimen", getEngine() === "webview", () => { store.engine = "webview"; rerender(); }),
      Btn("Cari WebView sekarang", false, () => { findWebView(true); rerender(); }),
      Note(
        "Hasil pencarian WebView: " +
          (webViewComp ? "DITEMUKAN. " : webViewTried ? "tidak ditemukan. " : "belum dicari. ") +
          Object.keys(lookups).map((k) => k + " = " + lookups[k]).join("; ")
      ),
      Head("Komponen video yang terdeteksi"),
      Note(
        vids.length
          ? "Pilih satu untuk dipakai memutar video:"
          : "Belum ada. Setelah Discord dibuka ulang, putar sebuah video di chat (ketuk file video), lalu kembali ke sini."
      ),
      ...vids.map((v) => Btn(v + "  [" + (videoProps[v] || "-") + "]", vn === v, () => { store.videoName = v; rerender(); })),

      Head("Kegelapan lapisan di atas gambar"),
      ...OVERLAYS.map(([l, v]) => Btn(l, getOverlay() === v, () => { store.overlay = v; rerender(); })),
      Head("Semua komponen terdeteksi (" + seen.size + ")"),
      React.createElement(
        RN.Text,
        { selectable: true, style: { color: "#9C7FA8" } },
        Array.from(seen).sort().join(", ")
      )
    );
  };

  return {
    settings: Settings,
    onLoad() {
      try {
        const rt = findByProps("jsx", "jsxs");
        if (rt) {
          unpatches.push(before("jsx", rt, hook));
          unpatches.push(before("jsxs", rt, hook));
        }
        unpatches.push(before("createElement", React, hook));
      } catch (e) {
        console.log("[AkameBG] gagal memasang patch", e);
      }
    },
    onUnload() {
      unpatches.forEach((u) => u());
      unpatches.length = 0;
    },
  };
})();
