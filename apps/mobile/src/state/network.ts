import NetInfo from '@react-native-community/netinfo';
import { onlineManager } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { config } from '@/config/env';

// Üçüncü taraf erişilebilirlik adresine (varsayılan bir Google uç noktası) istek atılmasın:
// yalnız cihazın bağlantı durumu kullanılır.
NetInfo.configure({ reachabilityShouldRun: () => false });

/** Çevrimiçi durumu; react-query'nin onlineManager'ını da besler (çevrimdışıyken istek kuyruğa alınır). */
export function useOnline(): boolean {
  const [online, setOnline] = useState(true);
  useEffect(() => {
    // Sunucusuz sürüm ağ kullanmaz: uçak modunda da çalışır, çevrimdışı uyarısı göstermez.
    if (config.serverless) {
      onlineManager.setOnline(true);
      return;
    }
    return NetInfo.addEventListener((s) => {
      const value = s.isConnected !== false;
      setOnline(value);
      onlineManager.setOnline(value);
    });
  }, []);
  return online;
}
