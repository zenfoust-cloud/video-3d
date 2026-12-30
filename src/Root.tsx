import { Composition } from "remotion";
import { Video3D } from "./Video3D";

export const Root: React.FC = () => (
  <Composition
    id="Video3D"
    component={Video3D}
    durationInFrames={450}
    fps={30}
    width={1080}
    height={1920}
  />
);
