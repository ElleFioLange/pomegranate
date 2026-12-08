import BasicText from "@/components/basic-text";
import Rule from "@/components/rule";
import { REPO_URL } from "@/utils/repo";
import { Build, latestRelease } from "@/utils/releases";

// Rebuilt at most once an hour, so a new GitHub release shows up here by itself
export const revalidate = 3600;

const megabytes = (bytes: number) => `${Math.round(bytes / 1e6)} MB`;

const Platform = ({ name, builds }: { name: string; builds: Build[] }) => (
  <div className="flex flex-col gap-1">
    <h2>{name}</h2>
    {builds.length ? (
      builds.map((build) => (
        <a key={build.name} href={build.url} className="font-cormorant">
          {build.name}{" "}
          <span className="opacity-60">({megabytes(build.size)})</span>
        </a>
      ))
    ) : (
      <p className="opacity-60">Not in this release</p>
    )}
  </div>
);

export default async function Download() {
  const release = await latestRelease();

  return (
    <BasicText>
      <h1>Download</h1>
      {release ? (
        <>
          <h2>
            Pomegranate {release.version},{" "}
            {new Date(release.date).toLocaleDateString("en-US", {
              year: "numeric",
              month: "long",
              day: "numeric",
            })}
          </h2>
          <Rule />
          <div className="grid sm:grid-cols-3 gap-6 my-4">
            <Platform name="macOS" builds={release.mac} />
            <Platform name="Windows" builds={release.windows} />
            <Platform name="Linux" builds={release.linux} />
          </div>
          <p>
            What&apos;s new is in the{" "}
            <a href={release.url} target="_blank">
              release notes
            </a>
            , and older versions are on{" "}
            <a href={`${REPO_URL}/releases`} target="_blank">
              GitHub
            </a>
            .
          </p>
        </>
      ) : (
        <>
          <h2>The first release is on its way.</h2>
          <Rule />
          <p>
            There are no builds to download yet. When there are, they&apos;ll
            be here for macOS, Windows and Linux, and on{" "}
            <a href={`${REPO_URL}/releases`} target="_blank">
              GitHub
            </a>
            .
          </p>
        </>
      )}
      <h2 className="mt-6">Build it yourself</h2>
      <p>
        Pomegranate builds from source with{" "}
        <a href="https://nodejs.org" target="_blank">
          Node.js
        </a>{" "}
        and{" "}
        <a href="https://pnpm.io" target="_blank">
          pnpm
        </a>
        :
      </p>
      <pre>
        <code>{`git clone ${REPO_URL}.git
cd pomegranate
pnpm install
pnpm dev`}</code>
      </pre>
      <p>
        <code>pnpm dev</code> runs it with live reload. To package the app, use{" "}
        <code>pnpm build:mac</code>, <code>pnpm build:win</code> or{" "}
        <code>pnpm build:linux</code>.
      </p>
    </BasicText>
  );
}
