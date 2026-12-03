(() => {
  // ===== PENGATURAN =====
  const IMAGE_URL =
    "https://raw.githubusercontent.com/Zerotrust291/Akame/main/assets/2014-07-14-660777.jpeg";
  // Komponen yang bisa diberi latar. Pilih lewat halaman pengaturan plugin.
  const CANDIDATES = [
    "ChannelListFastList", // daftar channel (terbukti jalan, mode wrap)
    "ChannelListPanelBackdrop",
    "GuildChannels",
    "GuildChannelsList",
    "ChannelList",
    "SearchableSettingsList", // layar Settings (BELUM diuji)
    "SettingsList", // layar Settings (BELUM diuji)
  ];
  const OVERLAYS = [
    ["Ringan (0.30)", 0.3],
    ["Sedang (0.45)", 0.45],
    ["Gelap (0.60)", 0.6],
    ["Sangat gelap (0.75)", 0.75],
  ];
  const PROBE = /channel|guild|sidebar|categor|thread|list|setting|profile|account/i;
  // ======================

  const { before } = vendetta.patcher;
  const { findByProps } = vendetta.metro;
  const { React, ReactNative: RN } = vendetta.metro.common;

  const store = (vendetta.plugin && vendetta.plugin.storage) || {};
  const getTargets = () => {
    const t = store.targets || {};
    const out = Object.keys(t).filter((k) => t[k]);
    if (store.target && !out.includes(store.target)) out.push(store.target); // versi lama
    return out;
  };
  const getMode = () => store.mode || "wrap"; // "wrap" | "replace"
  const getOverlay = () => (typeof store.overlay === "number" ? store.overlay : 0.45);

  const seen = new Set();
  const wrapped = new Map();
  const unpatches = [];

  const nameOf = (t) =>
    t &&
    (t.displayName ||
      t.name ||
      (t.type && (t.type.displayName || t.type.name)) ||
      (t.render && (t.render.displayName || t.render.name)));

  const Layers = (children) =>
    React.createElement(
      RN.ImageBackground,
      {
        source: { uri: IMAGE_URL },
        style: getMode() === "replace" ? RN.StyleSheet.absoluteFill : { flex: 1 },
        resizeMode: "cover",
      },
      React.createElement(
        RN.View,
        { style: { flex: 1, backgroundColor: "rgba(0,0,0," + getOverlay() + ")" } },
        children
      )
    );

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
      if (args[1] && args[1].__akameSkip) return;
      const name = nameOf(type);
      if (!name) return;
      if (getTargets().includes(name)) {
        args[0] = wrap(type, name);
      } else if (PROBE.test(name) && !seen.has(name) && seen.size < 400) {
        seen.add(name);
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
    const on = getTargets();
    const toggle = (c) => {
      const t = { ...(store.targets || {}) };
      t[c] = !on.includes(c);
      if (store.target === c) store.target = "";
      store.targets = t;
      rerender();
    };
    return React.createElement(
      RN.ScrollView,
      { style: { flex: 1 }, contentContainerStyle: { padding: 16 } },
      React.createElement(
        RN.Text,
        { style: { color: "#fff" } },
        "Ketuk untuk menyalakan/mematikan tiap komponen (boleh lebih dari satu). Perubahan berlaku setelah Discord ditutup paksa dan dibuka lagi."
      ),
      Head("Komponen yang diberi latar"),
      ...CANDIDATES.map((c) => Btn((on.includes(c) ? "ON  " : "OFF ") + c, on.includes(c), () => toggle(c))),
      Btn("Matikan semua", on.length === 0, () => { store.targets = {}; store.target = ""; rerender(); }),
      Head("Mode"),
      Btn("wrap (latar di belakang komponen)", getMode() === "wrap", () => { store.mode = "wrap"; rerender(); }),
      Btn("replace (ganti komponen dengan latar)", getMode() === "replace", () => { store.mode = "replace"; rerender(); }),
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
