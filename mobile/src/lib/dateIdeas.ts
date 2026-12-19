// Ideias prontas de encontro (onda 2 dos benchmarks: Lovewick usa 750+ ideias como porta de entrada).
// Catálogo fixo, sem servidor: a pessoa guarda nos desejos ou propõe como encontro.
// format: remote = à distância, in_person = no reencontro. cost: 0 grátis … 3 caro.

export type DateIdea = { id: string; format: 'remote' | 'in_person'; minutes: number; cost: 0 | 1 | 2 | 3; pt: string; en: string };

export const DATE_IDEAS: DateIdea[] = [
  // À distância
  { id: 'r-cook', format: 'remote', minutes: 90, cost: 1, pt: 'Cozinhar a mesma receita em chamada', en: 'Cook the same recipe on a call' },
  { id: 'r-movie', format: 'remote', minutes: 120, cost: 0, pt: 'Ver um filme dando play juntos', en: 'Watch a movie pressing play together' },
  { id: 'r-walk', format: 'remote', minutes: 30, cost: 0, pt: 'Caminhada em chamada, cada um na sua cidade', en: 'Walk on a call, each in your own city' },
  { id: 'r-coffee', format: 'remote', minutes: 30, cost: 0, pt: 'Café da manhã de um com o jantar do outro', en: "One's breakfast with the other's dinner" },
  { id: 'r-playlist', format: 'remote', minutes: 60, cost: 0, pt: 'Montar uma playlist a quatro mãos', en: 'Build a playlist together' },
  { id: 'r-museum', format: 'remote', minutes: 60, cost: 0, pt: 'Visitar um museu virtual juntos', en: 'Visit a virtual museum together' },
  { id: 'r-game', format: 'remote', minutes: 60, cost: 0, pt: 'Jogar um jogo online em dupla', en: 'Play an online game as a team' },
  { id: 'r-book', format: 'remote', minutes: 30, cost: 1, pt: 'Ler o mesmo livro e conversar sobre um capítulo', en: 'Read the same book and talk about a chapter' },
  { id: 'r-letters', format: 'remote', minutes: 60, cost: 1, pt: 'Escrever cartas de papel e abrir juntos na chamada', en: 'Write paper letters and open them together on a call' },
  { id: 'r-delivery', format: 'remote', minutes: 60, cost: 2, pt: 'Pedir comida um para o outro e jantar em chamada', en: 'Order food for each other and dine on a call' },
  { id: 'r-stars', format: 'remote', minutes: 30, cost: 0, pt: 'Olhar a lua ao mesmo tempo, cada um da sua janela', en: 'Look at the moon at the same time from your windows' },
  { id: 'r-quiz', format: 'remote', minutes: 30, cost: 0, pt: 'Quiz sobre a nossa história, cada um faz as perguntas', en: 'A quiz about our story, each writes the questions' },
  { id: 'r-draw', format: 'remote', minutes: 30, cost: 0, pt: 'Desenhar um ao outro em chamada e trocar os desenhos', en: 'Draw each other on a call and swap drawings' },
  { id: 'r-tour', format: 'remote', minutes: 30, cost: 0, pt: 'Tour pela casa ou pelo bairro mostrando um canto novo', en: 'Give a home or neighborhood tour of a new spot' },
  { id: 'r-plan', format: 'remote', minutes: 60, cost: 0, pt: 'Planejar a próxima visita dia por dia', en: 'Plan the next visit day by day' },
  { id: 'r-workout', format: 'remote', minutes: 30, cost: 0, pt: 'Treino ou alongamento juntos em vídeo', en: 'Work out or stretch together on video' },
  { id: 'r-karaoke', format: 'remote', minutes: 60, cost: 0, pt: 'Karaokê a distância, cada um escolhe três músicas', en: 'Long-distance karaoke, three songs each' },
  { id: 'r-class', format: 'remote', minutes: 60, cost: 1, pt: 'Fazer juntos uma aula online de algo novo', en: 'Take an online class in something new together' },
  { id: 'r-gift', format: 'remote', minutes: 30, cost: 1, pt: 'Abrir em chamada um presente que chegou pelo correio', en: 'Open a mailed gift together on a call' },
  { id: 'r-sleep', format: 'remote', minutes: 240, cost: 0, pt: 'Dormir em chamada, como se estivessem lado a lado', en: 'Fall asleep on a call as if side by side' },
  // No reencontro
  { id: 'p-picnic', format: 'in_person', minutes: 120, cost: 1, pt: 'Piquenique no parque com as comidas favoritas de cada um', en: "Park picnic with each other's favorite foods" },
  { id: 'p-local', format: 'in_person', minutes: 120, cost: 1, pt: 'Um mostra o bairro do outro como guia', en: 'One plays tour guide in their neighborhood' },
  { id: 'p-market', format: 'in_person', minutes: 90, cost: 1, pt: 'Feira de manhã e cozinhar o que comprarem', en: 'Morning market, then cook what you buy' },
  { id: 'p-sunset', format: 'in_person', minutes: 60, cost: 0, pt: 'Ver o pôr do sol do lugar mais alto da cidade', en: 'Watch the sunset from the highest spot in town' },
  { id: 'p-photo', format: 'in_person', minutes: 60, cost: 1, pt: 'Cabine de fotos ou ensaio de fotos só de vocês', en: 'A photo booth or a photo walk just for you two' },
  { id: 'p-trip', format: 'in_person', minutes: 240, cost: 2, pt: 'Bate-volta para uma cidade perto', en: 'A day trip to a nearby town' },
  { id: 'p-breakfast', format: 'in_person', minutes: 60, cost: 1, pt: 'Café da manhã na cama no primeiro dia', en: 'Breakfast in bed on the first day' },
  { id: 'p-class', format: 'in_person', minutes: 120, cost: 2, pt: 'Aula de cerâmica, dança ou culinária juntos', en: 'A pottery, dance or cooking class together' },
  { id: 'p-bike', format: 'in_person', minutes: 120, cost: 1, pt: 'Passeio de bicicleta sem destino', en: 'A bike ride with no destination' },
  { id: 'p-concert', format: 'in_person', minutes: 180, cost: 2, pt: 'Show ou apresentação de uma banda local', en: 'A gig by a local band' },
  { id: 'p-firsts', format: 'in_person', minutes: 120, cost: 1, pt: 'Repetir o lugar do primeiro encontro', en: 'Go back to the place of your first date' },
  { id: 'p-bookstore', format: 'in_person', minutes: 60, cost: 1, pt: 'Livraria: cada um escolhe um livro para o outro', en: 'Bookstore: each picks a book for the other' },
  { id: 'p-dinner', format: 'in_person', minutes: 120, cost: 3, pt: 'Jantar especial num restaurante que vocês guardaram', en: 'A special dinner at a place you have been saving' },
  { id: 'p-home', format: 'in_person', minutes: 240, cost: 0, pt: 'Dia inteiro em casa: filmes, cobertor e nada marcado', en: 'A whole day at home: movies, blanket, no plans' },
  { id: 'p-hike', format: 'in_person', minutes: 240, cost: 0, pt: 'Trilha leve com lanche no topo', en: 'An easy hike with a snack at the top' },
  { id: 'p-capsule', format: 'in_person', minutes: 60, cost: 0, pt: 'Escrever uma cápsula do tempo para abrir no próximo ano', en: 'Write a time capsule to open next year' },
  { id: 'p-museum', format: 'in_person', minutes: 120, cost: 1, pt: 'Museu ou exposição que um dos dois ainda não viu', en: 'A museum or show one of you has not seen' },
  { id: 'p-farewell', format: 'in_person', minutes: 60, cost: 1, pt: 'Ritual da última noite: um lugar só de vocês', en: 'Last-night ritual: a place just for you two' },
];

export function matchIdeas(format: 'remote' | 'in_person', minutes: number) {
  return DATE_IDEAS.filter((i) => i.format === format && i.minutes <= minutes);
}
