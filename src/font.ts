import { loadFont } from "@remotion/fonts";
import { staticFile } from "remotion";
// Police de la marque (Inter, licence OFL), embarquée dans le repo : aucun appel réseau au rendu.
export const fontFamily = "Inter";
for (const w of ["700", "800", "900"]) {
  loadFont({ family: fontFamily, url: staticFile(`fonts/inter-${w}.woff2`), weight: w, format: "woff2" });
  loadFont({ family: fontFamily, url: staticFile(`fonts/inter-ext-${w}.woff2`), weight: w, format: "woff2", unicodeRange: "U+0100-02AF, U+0304, U+0308, U+0329, U+1E00-1E9F, U+1EF2-1EFF, U+2020, U+20A0-20AB, U+20AD-20C0, U+2113, U+2C60-2C7F, U+A720-A7FF" });
}
