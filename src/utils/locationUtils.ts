import { logger } from './logger';

export interface Coords {
  lat: number;
  lon: number;
}

const DEFAULT_COORDS: Coords = { lat: -23.5505, lon: -46.6333 };

export async function buscarCoordenadas(address: string): Promise<Coords> {
  try {
    const formattedAddress = address
      .replace(/\s+/g, ' ')
      .replace(/, Rondônia,/, ',')
      .replace(/, Mato Grosso,/, ',')
      .replace(/, Amazonas,/, ',')
      .trim();

    const searchQueries = [
      formattedAddress,
      `${formattedAddress}, Brasil`,
      formattedAddress.replace(', Brasil', ''),
      formattedAddress.includes('RS')
        ? formattedAddress.replace(', RS', ', Rio Grande do Sul, Brasil')
        : null,
      formattedAddress.includes('Rio Grande do Sul') ? formattedAddress : null,
      formattedAddress.includes('Novo Hamburgo')
        ? formattedAddress.replace(/.*Novo Hamburgo.*/, 'Novo Hamburgo, Rio Grande do Sul, Brasil')
        : null,
      formattedAddress.includes('Novo Hamburgo') ? 'Novo Hamburgo, RS, Brasil' : null,
    ].filter(Boolean) as string[];

    for (const query of searchQueries) {
      try {
        const response = await fetch(
          `https://nominatim.openstreetmap.org/search?format=json&q=${encodeURIComponent(query)}&limit=1&countrycodes=br&addressdetails=1&email=anunciai@anunciai.app.br&accept-language=pt-BR`
        );
        if (!response.ok) continue;
        const data = await response.json();
        if (data?.length > 0 && data[0].importance > 0.3) {
          return { lat: parseFloat(data[0].lat), lon: parseFloat(data[0].lon) };
        }
      } catch {
        continue;
      }
    }

    logger.warn('Nenhuma coordenada precisa encontrada para:', formattedAddress);
  } catch (error) {
    logger.error('Erro ao buscar coordenadas:', error);
  }

  return DEFAULT_COORDS;
}

export async function buscarCep(cepValue: string): Promise<{
  logradouro: string;
  bairro: string;
  cidade: string;
  uf: string;
  latitude: number;
  longitude: number;
} | null> {
  if (cepValue.length !== 8) return null;
  try {
    const response = await fetch(`https://viacep.com.br/ws/${cepValue}/json/`);
    const data = await response.json();
    if (data.erro) return null;

    const addressParts = [data.logradouro, data.bairro, data.localidade, data.uf, 'Brasil']
      .filter(Boolean)
      .join(', ');
    const coords = await buscarCoordenadas(addressParts);

    return {
      logradouro: data.logradouro ?? '',
      bairro: data.bairro ?? '',
      cidade: data.localidade ?? '',
      uf: data.uf ?? '',
      latitude: coords.lat,
      longitude: coords.lon,
    };
  } catch (error) {
    logger.error('Erro ao buscar CEP:', error);
    return null;
  }
}
