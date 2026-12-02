(() => {
  // ===== PENGATURAN =====
  const IMAGE_URL =
    "https://raw.githubusercontent.com/Zerotrust291/Akame/main/assets/2014-07-14-660777.jpeg";
  const OVERLAY = "rgba(0,0,0,0.45)"; // lapisan gelap agar teks terbaca
  // TAHAP 1: biarkan kosong -> mode PROBE (hanya mencatat nama komponen di log)
  // TAHAP 2: isi nama komponen hasil probe, mis. ["NamaKomponen"]
  const TARGETS = [];
  const PROBE = /channel|guild|sidebar|categor|thread|list/i;
  // ======================

  const { before } = vendetta.patcher;
  const { findByProps } = vendetta.metro;
  const { React, ReactNative: RN } = vendetta.metro.common;

  const seen = new Set();
  const wrapped = new Map();
  const unpatches = [];

  const nameOf = (t) =>
    t &&
    (t.displayName ||
      t.name ||
      (t.type && (t.type.displayName || t.type.name)) ||
      (t.render && (t.render.displayName || t.render.name)));

  function wrap(Orig, name) {
    if (wrapped.has(Orig)) return wrapped.get(Orig);
    const W = (props) =>
      React.createElement(
        RN.ImageBackground,
        { source: { uri: IMAGE_URL }, style: { flex: 1 }, resizeMode: "cover" },
        React.createElement(
          RN.View,
          { style: { flex: 1, backgroundColor: OVERLAY } },
          React.createElement(Orig, { ...props, __akameSkip: true })
        )
      );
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
      if (TARGETS.includes(name)) {
        args[0] = wrap(type, name);
      } else if (TARGETS.length === 0 && PROBE.test(name) && !seen.has(name)) {
        if (seen.size < 400) seen.add(name);
        console.log("[AkameBG] komponen:", name);
      }
    } catch (e) {
      console.log("[AkameBG] error", e);
    }
  }

  // Halaman pengaturan: menampilkan nama komponen yang terdeteksi (bisa disalin)
  const Settings = () => {
    const [, force] = React.useState(0);
    React.useEffect(() => {
      const i = setInterval(() => force((n) => n + 1), 1000);
      return () => clearInterval(i);
    }, []);
    const names = Array.from(seen).sort();
    return React.createElement(
      RN.ScrollView,
      { style: { flex: 1 }, contentContainerStyle: { padding: 16 } },
      React.createElement(
        RN.Text,
        { style: { color: "#ffffff", marginBottom: 12 } },
        "Terdeteksi: " + names.length +
          ". Buka daftar channel sebuah server, geser-geser, lalu kembali ke halaman ini. Tahan teks di bawah untuk menyalin."
      ),
      React.createElement(
        RN.Text,
        { selectable: true, style: { color: "#E2A6EC" } },
        names.join("\n")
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
