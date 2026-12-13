import '@fontsource-variable/manrope/index.css';
import '@fontsource-variable/inter/index.css';
import 'maplibre-gl/dist/maplibre-gl.css';
import 'leaflet/dist/leaflet.css';
import './globals.css';
import './orbit.css';
import { Campus } from '@/components/Campus';

export const metadata = {
  title: 'KampusRath · KIIT shared rides',
  description: 'Find a shared ride from KIIT to Bhubaneswar station or airport.',
};
export default function Layout({ children }) {
  return (
    <html lang="en">
      <body>
        <Campus>{children}</Campus>
      </body>
    </html>
  );
}
