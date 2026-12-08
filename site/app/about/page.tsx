import BasicText from "@/components/basic-text";
import Rule from "@/components/rule";
import Link from "next/link";

export default function About() {
  return (
    <BasicText>
      <h1>Pomegranate</h1>
      <h2>is a live video mixer for Hydra.</h2>
      <Rule />
      <p>
        Write as many{" "}
        <a href="https://hydra.ojack.xyz" target="_blank">
          Hydra
        </a>{" "}
        patches as you like, each running on its own layer, mix them into one
        picture for the projector, and rehearse the next look before you send
        it live.
      </p>
      <p>
        It is made for performing: every patch keeps running while you write
        the next one, a typo never stops the show, and the mix you rehearse
        never reaches the audience until you send it.
      </p>
      <h2 className="mt-6">Layers</h2>
      <ul>
        <li>Any number of Hydra layers, each with its own Hydra and clock.</li>
        <li>
          Preview a patch behind the editor while the layer&apos;s live picture
          keeps playing in the corner.
        </li>
        <li>Patches can draw to eight outputs, o0 to o7.</li>
        <li>
          Monitors for every output of the patch you&apos;re on, every other
          layer, and the program.
        </li>
      </ul>
      <h2 className="mt-6">Mixer</h2>
      <ul>
        <li>
          Opacity, blend mode and order for each layer&apos;s graphics, and for
          its code drawn over the picture.
        </li>
        <li>Presets you can crossfade between over a fade time you set.</li>
        <li>
          A preview mix to rehearse in, then fade or cut to it from live.
        </li>
      </ul>
      <h2 className="mt-6">Performing</h2>
      <ul>
        <li>A performance window for the projector, full screen.</li>
        <li>Any aspect ratio, and recording the show to video.</li>
        <li>Microphone input for audio-reactive patches, and cameras.</li>
        <li>
          Sessions that keep a whole set: every layer, the mix and the presets.
        </li>
      </ul>
      <h2 className="mt-6">Writing</h2>
      <ul>
        <li>
          Autocomplete for Hydra&apos;s functions, snippets, formatting and VS
          Code keys.
        </li>
        <li>
          A file browser that previews a patch live when you hover it, with
          example patches to start from.
        </li>
        <li>
          Poiesis, a layer for live writing, where each line you run chains an
          effect onto the program.
        </li>
        <li>
          Docs for Hydra and Pomegranate built in, the same ones that are{" "}
          <Link href="/docs">here</Link>.
        </li>
      </ul>
      <Rule />
      <p>
        Pomegranate is made by{" "}
        <a href="https://art.ellelm.com" target="_blank">
          Elle Fiorentino-Lange
        </a>
        . It is an Electron app for macOS, Windows and Linux, and its source is
        on{" "}
        <a href="https://github.com/ElleFioLange/pomegranate" target="_blank">
          GitHub
        </a>
        .
      </p>
    </BasicText>
  );
}
