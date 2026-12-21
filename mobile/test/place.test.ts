import { describe, expect, it } from 'vitest';
import { gpsFromExif, roundPlace } from '../src/lib/place';

describe('GPS da foto', () => {
  it('lê os formatos de Android e iOS, com hemisfério', () => {
    expect(gpsFromExif({ GPSLatitude: 22.98, GPSLatitudeRef: 'S', GPSLongitude: 43.19, GPSLongitudeRef: 'W' })).toEqual({ lat: -22.98, lng: -43.19 });
    expect(gpsFromExif({ '{GPS}': { Latitude: 40.78, LatitudeRef: 'N', Longitude: 73.96, LongitudeRef: 'W' } })).toEqual({ lat: 40.78, lng: -73.96 });
  });
  it('ignora ausência, zero e lixo', () => {
    expect(gpsFromExif(null)).toBeNull();
    expect(gpsFromExif({})).toBeNull();
    expect(gpsFromExif({ GPSLatitude: 0, GPSLongitude: 0 })).toBeNull();
    expect(gpsFromExif({ GPSLatitude: 'abc', GPSLongitude: 3 })).toBeNull();
  });
  it('arredonda como o servidor', () => {
    expect(roundPlace({ lat: -22.988765, lng: -43.193412 })).toEqual({ lat: -22.989, lng: -43.193 });
  });
});
