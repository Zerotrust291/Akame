(() => {
  // ===== PENGATURAN =====
  const IMAGE_URL =
    "https://raw.githubusercontent.com/Zerotrust291/Akame/main/assets/2014-07-14-660777.jpeg";
  const OVERLAY = "rgba(0,0,0,0.45)"; // lapisan gelap agar teks terbaca
  // Nama komponen kandidat (hasil probe di HP Anda). Dipilih lewat halaman pengaturan plugin.
  const CANDIDATES = [
    "ChannelListPanelBackdrop",
    "GuildChannels",
    "GuildChannelsList",
    "ChannelList",
    "ChannelListFastList",
  ];
  const PROBE = /channel|guild|sidebar|categor|thread|list/i;
  // ======================

  const { before } = vendetta.patcher;
  const { findByProps } = vendetta.metro;
  const { React, ReactNative: RN } = vendetta.metro.common;

  // penyimpanan pilihan (tetap setelah restart bila storage tersedia)
  const store = (vendetta.plugin && vendetta.plugin.storage) || {};
  const getTarget = () => store.target || ""; // kosong = mati (aman)
  const getMode = () => store.mode || "replace"; // "replace" | "wrap"

  const seen = new Set();
  const wrapped = new Map();
  const unpatches = [];

  const nameOf = (t) =>
    t &&
    (t.displayName ||
      t.name ||
      (t.type && (t.type.displayName || t.type.name)) ||
      (t.render && (t.render.displayName || t.render.name)));

  const Img = (children) =>
    React.createElement(
      RN.ImageBackground,
      {
        source: { uri: IMAGE_URL },
        style: getMode() === "replace" ? RN.StyleSheet.absoluteFill : { flex: 1 },
        resizeMode: "cover",
      },
      React.createElement(
        RN.View,
        { style: { flex: 1, backgroundColor: OVERLAY } },
        children
      )
    );

  function wrap(Orig, name) {
    if (wrapped.has(Orig)) return wrapped.get(Orig);
    const W = (props) =>
      getMode() === "replace"
        ? Img(null)
        : Img(React.createElement(Orig, { ...props, __akameSkip: true }));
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
      if (name === getTarget()) {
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

  const Settings = () => {
    const [, force] = React.useState(0);
    const rerender = () => force((n) => n + 1);
    const t = getTarget();
    const m = getMode();
    return React.createElement(
      RN.ScrollView,
      { style: { flex: 1 }, contentContainerStyle: { padding: 16 } },
      React.createElement(
        RN.Text,
        { style: { color: "#fff", marginBottom: 12 } },
        "Pilih satu komponen lalu TUTUP PAKSA Discord dan buka lagi. Pilih 'Mati' untuk menonaktifkan."
      ),
      Btn("Mati (tidak ada target)", t === "", () => { store.target = ""; rerender(); }),
      ...CANDIDATES.map((c) =>
        Btn(c, t === c, () => { store.target = c; rerender(); })
      ),
      React.createElement(
        RN.Text,
        { style: { color: "#E2A6EC", marginTop: 12, marginBottom: 8 } },
        "Mode"
      ),
      Btn("replace (ganti komponen dengan gambar)", m === "replace", () => { store.mode = "replace"; rerender(); }),
      Btn("wrap (gambar di belakang komponen)", m === "wrap", () => { store.mode = "wrap"; rerender(); }),
      React.createElement(
        RN.Text,
        { style: { color: "#9C7FA8", marginTop: 12 } },
        "Terdeteksi saat ini: " + Array.from(seen).sort().join(", ")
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
