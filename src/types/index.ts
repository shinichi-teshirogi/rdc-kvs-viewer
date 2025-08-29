// --- MQTT関連の型定義 ---
export type MqttStatus = 'Disconnected' | 'Connecting' | 'Connected' | 'Error';

export interface MqttMessage {
  topic: string;
  payload: string;
  timestamp: Date;
}

// --- APIオブジェクト ---
export interface Place {
  id: number;
  name: string;
  place_type: string;
  center_lat: string;
  center_lng: string;
  initial_zoom: number;
}

export interface CarType {
  id: number;
  type_name: string;
  description: string;
  move_type: 'wheels' | 'crawler' | 'other';
  width: string | null;
  height: string | null;
  length: string | null;
  cutting_width: string | null;
  curvature: string | null;
  turning_radius: string | null;
}

export interface Car {
  id: number;
  name: string;
  mqtt_id: string;
  car_type: number;
  base_place: number;
  assigned_route: number | null;
  assignment_status: 'none' | 'assigned' | 'in_progress' | 'completed' | 'failed';
}

export interface CarWithStatus extends Car {
  isOnline: boolean;
}

// --- 地図関連 ---
export interface Position {
  lat: number;
  lng: number;
}

export interface WayPoint {
  id: number;
  route?: number;
  sequence_number: number;
  latitude: string;
  longitude: string;
  altitude: string | null;
  blade_active: boolean;
  heading: number | null;
  aux_wp?: boolean;
  is_direct_path?: boolean;
}

export interface RouteWithWaypoints {
  id: number;
  name: string;
  description: string;
  place: number;
  car_type: number;
  waypoints: WayPoint[];
}

// --- RouteArea & AreaPoint ---
export interface RouteArea {
  id: number;
  name: string;
  description: string;
  place: number;
  status: 'draft' | 'defined' | 'archived';
  version: number;
  source_data_hint: string;
  generation_parameters: any | null;
}

export interface AreaPoint {
  id: number;
  area: number;
  sequence_number: number;
  latitude: string;
  longitude: string;
}

// --- テレメトリ ---
export interface VehicleLocation {
  mqttId: string;
  position: Position;
  yaw: number;
}

export interface VehicleTelemetry {
  sensorInfo: {
    position: {
      latitude: number;
      longitude: number;
      altitude?: number;
      fixState: number;
      positionCovariance: number[];
    };
    imu: { roll: number; pitch: number; yaw: number; };
  };
  vehicleInfo: {
    state: number;
    controlAuthority: boolean;
    pause: boolean;
    maxSpeed: number;
    safetyStop: number;
  };
  missionInfo: { state: number; reachedIndex: number; };
  mowerInfo: { bladeSwitch: boolean; engineSwitch: boolean; cuttingHeight: number; };
}


export type Vertex = { id: string | number; lat: number; lng: number };

export type ExportFeatureCollection = {
  type: 'FeatureCollection';
  features: Array<{
    type: 'Feature';
    geometry: {
      type: 'Polygon';
      coordinates: number[][][];
    };
    properties: any;
  }>;
};
