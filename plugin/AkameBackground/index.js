(() => {
  // ===== PENGATURAN =====
  const IMAGE_URL =
    "https://raw.githubusercontent.com/Zerotrust291/Akame/main/assets/2014-07-14-660777.jpeg";
  const VIDEO_URL =
    "https://raw.githubusercontent.com/Zerotrust291/Akame/main/plugin/AkameBackground/assets/bg-video.mp4";
  const OVERLAY = "rgba(0,0,0,0.45)"; // lapisan gelap agar teks terbaca
  const CANDIDATES = [
    "ChannelListFastList",
    "ChannelListPanelBackdrop",
    "GuildChannels",
    "GuildChannelsList",
    "ChannelList",
  ];
  const PROBE = /channel|guild|sidebar|categor|thread|list|video|media|player|exo|playback|stream|clip/i;
  // ======================

  const { before } = vendetta.patcher;
  const { findByProps } = vendetta.metro;
  const { React, ReactNative: RN } = vendetta.metro.common;

  const store = (vendetta.plugin && vendetta.plugin.storage) || {};
  const getTarget = () => store.target || ""; // kosong = mati (aman)
  const getMode = () => store.mode || "replace"; // "replace" | "wrap"
  const getSource = () => store.source || "image"; // "image" | "video"
  const getVideoName = () => store.videoName || "";

  const seen = new Set();
  const wrapped = new Map();
  const unpatches = [];
  const videoComps = {}; // komponen video yang BENAR-BENAR pernah dirender Discord
  const videoProps = {}; // nama prop yang dipakai Discord pada komponen itu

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

  const Layers = (children) => {
    const V = getSource() === "video" ? videoComps[getVideoName()] : null;
    const fill = RN.StyleSheet.absoluteFill;
    return React.createElement(
      RN.ImageBackground,
      {
        source: { uri: IMAGE_URL },
        style: getMode() === "replace" ? fill : { flex: 1 },
        resizeMode: "cover",
      },
      V
        ? React.createElement(
            Boundary,
            null,
            React.createElement(V, {
              __akameVid: true,
              source: { uri: VIDEO_URL },
              style: fill,
              resizeMode: "cover",
              repeat: true,
              loop: true,
              muted: true,
              volume: 0,
              paused: false,
              playInBackground: false,
              playWhenInactive: false,
            })
          )
        : null,
      React.createElement(
        RN.View,
        { style: { flex: 1, backgroundColor: OVERLAY } },
        children
      )
    );
  };

  function wrap(Orig, name) {
    if (wrapped.has(Orig)) return wrapped.get(Orig);
    const W = (props) =>
      getMode() === "replace"
        ? Layers(null)
        : Layers(React.createElement(Orig, { ...props, __akameSkip: true }));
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
      // Deteksi berdasarkan props: komponen pemutar video biasanya menerima
      // salah satu dari paused/repeat/controls/onProgress bersama source/uri.
      const looksVideo =
        !!props &&
        typeof props === "object" &&
        ("paused" in props || "repeat" in props || "controls" in props || "onProgress" in props) &&
        ("source" in props || "uri" in props);
      let name = nameOf(type);
      if (!name && looksVideo) name = "anon-video";
      if (!name) return;
      if (name === getTarget()) {
        args[0] = wrap(type, name);
        return;
      }
      if ((PROBE.test(name) || looksVideo) && !seen.has(name) && seen.size < 400) seen.add(name);
      if (looksVideo || /video/i.test(name)) {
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

  const Settings = () => {
    const [, force] = React.useState(0);
    const rerender = () => force((n) => n + 1);
    React.useEffect(() => {
      const i = setInterval(() => force((n) => n + 1), 1500);
      return () => clearInterval(i);
    }, []);
    const t = getTarget();
    const m = getMode();
    const s = getSource();
    const vn = getVideoName();
    const vids = Object.keys(videoComps).sort();
    return React.createElement(
      RN.ScrollView,
      { style: { flex: 1 }, contentContainerStyle: { padding: 16 } },
      React.createElement(
        RN.Text,
        { style: { color: "#fff" } },
        "Perubahan berlaku setelah Discord ditutup paksa dan dibuka lagi. Pilih 'Mati' untuk menonaktifkan."
      ),
      Head("Target komponen"),
      Btn("Mati (tidak ada target)", t === "", () => { store.target = ""; rerender(); }),
      ...CANDIDATES.map((c) => Btn(c, t === c, () => { store.target = c; rerender(); })),
      Head("Mode"),
      Btn("replace (ganti komponen dengan latar)", m === "replace", () => { store.mode = "replace"; rerender(); }),
      Btn("wrap (latar di belakang komponen)", m === "wrap", () => { store.mode = "wrap"; rerender(); }),
      Head("Sumber latar"),
      Btn("Gambar (aman)", s === "image", () => { store.source = "image"; rerender(); }),
      Btn("Video (eksperimen)", s === "video", () => { store.source = "video"; rerender(); }),
      Head("Komponen video yang terdeteksi"),
      React.createElement(
        RN.Text,
        { style: { color: "#9C7FA8", marginBottom: 8 } },
        vids.length
          ? "Pilih satu untuk dipakai memutar video:"
          : "Belum ada. Setelah Discord dibuka ulang, putar sebuah video di chat (ketuk file video) lalu kembali ke halaman ini. Daftar diperbarui otomatis."
      ),
      ...vids.map((v) => Btn(v + "  [" + (videoProps[v] || "-") + "]", vn === v, () => { store.videoName = v; rerender(); })),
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
