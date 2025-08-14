/**
 * Utility for saving and restoring map position and zoom level
 */

export interface MapPosition {
  lng: number;
  lat: number;
  zoom: number;
}

const MAP_POSITION_KEY = 'worldplace_map_position';

export class MapStorageService {
  /**
   * Save current map position and zoom to localStorage
   */
  static savePosition(position: MapPosition): void {
    try {
      localStorage.setItem(MAP_POSITION_KEY, JSON.stringify(position));
    } catch (error) {
      console.warn('Failed to save map position to localStorage:', error);
    }
  }

  /**
   * Restore map position and zoom from localStorage
   */
  static restorePosition(): MapPosition | null {
    try {
      const saved = localStorage.getItem(MAP_POSITION_KEY);
      if (!saved) return null;
      
      const position = JSON.parse(saved) as MapPosition;
      
      // Validate the position data
      if (
        typeof position.lng === 'number' &&
        typeof position.lat === 'number' &&
        typeof position.zoom === 'number' &&
        position.lng >= -180 && position.lng <= 180 &&
        position.lat >= -90 && position.lat <= 90 &&
        position.zoom >= 0 && position.zoom <= 24
      ) {
        return position;
      }
      
      console.warn('Invalid map position data in localStorage');
      return null;
    } catch (error) {
      console.warn('Failed to restore map position from localStorage:', error);
      return null;
    }
  }

  /**
   * Clear saved map position
   */
  static clearPosition(): void {
    try {
      localStorage.removeItem(MAP_POSITION_KEY);
    } catch (error) {
      console.warn('Failed to clear map position from localStorage:', error);
    }
  }

  /**
   * Check if there's a saved position
   */
  static hasSavedPosition(): boolean {
    try {
      return localStorage.getItem(MAP_POSITION_KEY) !== null;
    } catch (error) {
      return false;
    }
  }
}
