import Image from "next/image";
import Gallery from "@/components/gallery";

// Hover a screen to bring it up, click it to read about it

const SCREENS = [
  {
    src: "/shots/overview.jpg",
    width: 1440,
    height: 899,
    title: "The control center",
    subtitle: "Editor, monitors, mixer and controls",
    text: "A patch drawing to six outputs, typed over its own live picture. Below, a monitor for each of its outputs, the other layers, and the program. On the right, the mixer and the controls.",
  },
  {
    src: "/shots/patch-preview.jpg",
    width: 1200,
    height: 749,
    title: "Preview Patch",
    subtitle: "Try it before it runs",
    text: "Your edit runs behind the editor while the layer's real output keeps playing in the corner. Nothing the audience sees changes until you run it.",
  },
  {
    src: "/shots/preview-mode.jpg",
    width: 1600,
    height: 1000,
    title: "Preview mode",
    subtitle: "A second mix to rehearse in",
    text: "The stage shows the preview mix and the mixer edits it, while the audience keeps seeing the live one. Send it to live with a crossfade, or cut.",
  },
  {
    src: "/shots/browser.jpg",
    width: 1600,
    height: 1000,
    title: "The file browser",
    subtitle: "Your patches by name",
    text: "Every patch in your folder, searchable, with a live preview of the one you hover.",
  },
  {
    src: "/shots/performance.jpg",
    width: 1600,
    height: 907,
    title: "The performance window",
    subtitle: "Only the mix",
    text: "The window the projector shows, full screen, with nothing on it but the picture.",
  },
  {
    src: "/shots/docs.jpg",
    width: 1439,
    height: 872,
    title: "Built-in docs",
    subtitle: "Hydra and Pomegranate",
    text: "Every Hydra function and every Pomegranate command, searchable from inside the app.",
  },
];

export default function Screens() {
  return (
    <Gallery>
      {SCREENS.map(({ src, width, height, title, subtitle, text }) => (
        <div key={src} className="sm:w-[64vw] sm:h-[40vw]">
          <Image src={src} width={width} height={height} alt={title} />
          <div>
            <h1>{title}</h1>
            <h2>{subtitle}</h2>
            <p>{text}</p>
          </div>
        </div>
      ))}
    </Gallery>
  );
}
