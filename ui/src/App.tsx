import WorldPlaceGL, { Pixel } from "./components/WorldPlaceGL";
import { Toaster } from "solid-sonner";
import { DaisyToast } from "./lib/toast";
export default function App() {
  const handlePlacePixel = (pixels: Pixel[]) => {
    console.log(`App: Pixel placed at (${pixels[0].x}, ${pixels[0].y}) with color ${pixels[0].color}`);
   
  };

  const handleErasePixel = (ix: number, iy: number) => {
    console.log(`App: Pixel erased at (${ix}, ${iy})`);
    // Additional logic for pixel erasure can be added here
  };

  return (
    <>
      <WorldPlaceGL
        pixelAreaM2={40_000}
        defaultView={{ lng: 0, lat: 20, zoom: 4 }}
        onPlacePixel={handlePlacePixel}
        onErasePixel={handleErasePixel}
      />
      <Toaster
        position="top-right"
        richColors
        closeButton
        expand
        visibleToasts={3}
        toastOptions={{
          duration: 3000,
        }}
      />
    </>
  );
}
