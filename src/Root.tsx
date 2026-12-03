import React from "react";
import { Composition, Still } from "remotion";
import { ClarivVideo, FPS, type ClarivProps } from "./pov/ClarivVideo";
import { PovV2 } from "./pov/PovV2";
import sample from "../content/sample.props.json";

export const RemotionRoot: React.FC = () => (
  <>
    <Composition
      id="ClarivVideo"
      component={ClarivVideo}
      width={1080}
      height={1920}
      fps={FPS}
      durationInFrames={1650}
      defaultProps={sample as unknown as ClarivProps}
      // Durée calculée d'après la durée réelle de l'audio (jamais en dur)
      calculateMetadata={({ props }) => ({ durationInFrames: Math.ceil(props.totalDuration * FPS) })}
    />
    <Still id="PovV2" component={PovV2} width={1080} height={1920} defaultProps={{ scene: "bureau" as const }} />
  </>
);
