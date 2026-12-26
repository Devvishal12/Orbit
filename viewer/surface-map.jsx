import { useEffect, useState } from 'react';
import * as THREE from 'three';

export function useEarthImagery(setting, highDefinition, setStatus) {
  const [loaded, setLoaded] = useState(null);
  useEffect(() => {
    if (setting !== 'daily') return;
    const yesterday = new Date(Date.now() - 86400000).toISOString().slice(0, 10);
    const params = new URLSearchParams({
      SERVICE: 'WMS', REQUEST: 'GetMap', VERSION: '1.1.1',
      LAYERS: 'VIIRS_SNPP_CorrectedReflectance_TrueColor', STYLES: '',
      SRS: 'EPSG:4326', BBOX: '-180,-90,180,90', WIDTH: highDefinition ? '2048' : '768',
      HEIGHT: highDefinition ? '1024' : '384', FORMAT: 'image/png', TRANSPARENT: 'TRUE', TIME: yesterday,
    });
    let active = true;
    let daily;
    setStatus('Loading NASA GIBS imagery for ' + yesterday + ' UTC…');
    const loader = new THREE.ImageLoader();
    loader.setCrossOrigin('anonymous');
    loader.load('https://gibs.earthdata.nasa.gov/wms/epsg4326/best/wms.cgi?' + params, image => {
      if (!active) return;
      const canvas = document.createElement('canvas');
      canvas.width = image.width;
      canvas.height = image.height;
      const context = canvas.getContext('2d');
      context.drawImage(image, 0, 0);
      // Treat a fully empty WMS tile as unavailable.
      const pixels = context.getImageData(0, 0, image.width, image.height).data;
      if (!pixels.some((value, index) => index % 4 === 3 && value > 0)) {
        setStatus('No imagery was returned for ' + yesterday + '. Showing the default map.');
        return;
      }
      daily = new THREE.CanvasTexture(canvas);
      daily.colorSpace = THREE.SRGBColorSpace;
      setLoaded({ texture: daily, highDefinition });
      setStatus('NASA GIBS imagery for ' + yesterday + ' UTC. The base map fills gaps.');
    }, undefined, () => {
      if (active) setStatus('Yesterday’s imagery is unavailable. Showing the default map.');
    });
    return () => {
      active = false;
      daily?.dispose();
      setLoaded(null);
    };
  }, [setting, highDefinition, setStatus]);
  return setting === 'daily' && loaded?.highDefinition === highDefinition ? loaded.texture : null;
}
