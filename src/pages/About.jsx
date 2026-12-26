import lawleyImg from '../assets/halls/lawley.webp'
import lawley480 from '../assets/halls/lawley-480.webp'
import jubileeImg from '../assets/halls/jubilee.webp'
import jubilee480 from '../assets/halls/jubilee-480.webp'
import toulouseImg from '../assets/halls/toulouse.webp'
import toulouse480 from '../assets/halls/toulouse-480.webp'
import sailImg from '../assets/halls/sail.webp'
import sail480 from '../assets/halls/sail-480.webp'

const LANDMARKS = [
  {
    era: '1905–1907',
    title: 'Lawley Hall',
    image: lawleyImg,
    image480: lawley480,
    alt: 'Lawley Hall heritage building at St. Joseph’s College',
    body: "Lawley Hall was opened by the Governor of Madras, Sir Arthur Lawley, for whom it is named, and completed by 1907. This is one of the two majestic landmark buildings of the college. From 1939–42, the College witnessed a flurry of construction including a Lawley wing projection (extension to Lawley Hall). Lawley Hall stands as a symbol of colonial-era architecture and the Jesuit commitment to education. In 2016, the college was one of only twelve colleges in India to be given Special Heritage Status by the Government of India. Lawley Hall, as one of the oldest buildings on campus, is very much part of that heritage legacy.",
  },
  {
    era: '1997',
    title: 'Jubilee Building',
    image: jubileeImg,
    image480: jubilee480,
    alt: 'Jubilee Building auditorium at St. Joseph’s College',
    body: "The Jubilee Building is part of a long tradition of named heritage structures at SJC. The College completed construction of two majestic buildings, Lawley Hall and Digby Hall, by 1907. From 1939–42, the College witnessed a flurry of construction activities including the Lawley wing projection, the first two blocks of the New Hostel, the Sacred Heart Hostel, the Brothers Hostel, the boarders' kitchen and dining halls, the Bellarmine Hall and Guest House, and the Bertram Building. This period marked the transformation of the college into a full-fledged campus with multiple functional halls for student life and academics.",
  },
  {
    era: '2023–2024',
    title: 'Toulouse Arena',
    image: toulouseImg,
    image480: toulouse480,
    alt: 'Toulouse Arena at St. Joseph’s College',
    body: "Rising magnificently within the ancient and hallowed grounds of St. Joseph's College, Trichy, the Toulouse Arena stands as a proud symbol of the institution's leap into the modern era. Named in honour of the Toulouse Province of France, from where the founding Jesuit fathers sailed to India nearly two centuries ago, this grand arena beautifully carries the weight of history in its very name. Its modern architecture features spacious interiors, state-of-the-art acoustics, and a vast seating capacity.",
  },
  {
    era: 'Modern Era',
    title: 'Sail Hall',
    image: sailImg,
    image480: sail480,
    alt: 'Sail Hall interior at St. Joseph’s College',
    body: "The echo of old corridors gives way to the hum of modern acoustics, designed to carry every word of a lecture or keynote with crystal clarity. Yet, even within its contemporary walls, the spirit of the institution lingers — in the Jesuit motto carved near its entrance, in the discipline of the students who fill its seats, and in the values passed down through generations. It is a space where history does not compete with modernity, but rather, inspires it.",
  },
]

export default function About() {
  return (
    <div className="w-full">
      {/* Header Band */}
      <section className="w-full bg-white py-10 text-[#334E88] sm:py-12">
        <div className="fluid-container">
          <h1 className="fluid-page-title pb-0.5 font-extrabold text-[#1A5BFA]">
            About Our Halls
          </h1>
          <p className="mt-2 max-w-[65ch] text-sm text-[#334E88] sm:text-base">
            St. Joseph&apos;s College Hall Booking Platform — Tiruchirappalli, Tamil Nadu, India.
          </p>
        </div>
      </section>

      {/* Expansion & Modern Spaces Narrative */}
      <section className="border-y border-[#BFDBFE] bg-[#F5F9FF] py-12 sm:py-16">
        <div className="fluid-container grid gap-10 md:grid-cols-2 lg:gap-16">
          <article className="max-w-[62ch]">
            <p className="font-mono text-xs font-medium text-[#1A5BFA]">1930s–1940s</p>
            <h2 className="mt-1.5 text-2xl font-bold text-[#0B1F52]">Expansion phase</h2>
            <p className="mt-3 text-sm leading-relaxed text-[#334E88] sm:text-base">
              Between 1939 and 1942, the college went through a major construction boom. During this period, new hostel blocks were built, dining halls and kitchen facilities were added, and additional halls and buildings supported growing student strength. This period marked the transformation of the college into a full-fledged campus with multiple functional halls for student life and academics.
            </p>
          </article>

          <article className="max-w-[62ch]">
            <p className="font-mono text-xs font-medium text-[#1A5BFA]">Est. 1844</p>
            <h2 className="mt-1.5 text-2xl font-bold text-[#0B1F52]">Modern Event Spaces</h2>
            <p className="mt-3 text-sm leading-relaxed text-[#334E88] sm:text-base">
              St. Joseph&apos;s College in Tiruchirappalli (Trichy) is one of the oldest educational institutions in India, established in 1844 by the Jesuits. Over time, as the college expanded, many important halls and buildings were constructed to support academics, research, and student activities. The campus includes facilities such as Marian Hall, Josephine Hall, Auditorium, Conference Halls, and Open Air Theatre with professional infrastructure and spacious seating arrangements.
            </p>
          </article>
        </div>
      </section>

      {/* Landmark Halls Alternating Editorial Splits */}
      <section className="bg-white py-14 sm:py-20">
        <div className="fluid-container flex flex-col gap-16 sm:gap-20">
          {LANDMARKS.map((item, idx) => {
            const reverse = idx % 2 === 1
            return (
              <article
                key={item.title}
                className="grid items-center gap-8 md:grid-cols-12 lg:gap-12"
              >
                <div className={reverse ? 'md:order-2 md:col-span-6' : 'md:col-span-6'}>
                  <img
                    src={item.image}
                    srcSet={`${item.image480} 480w, ${item.image} 900w`}
                    sizes="(max-width: 767px) 92vw, 46vw"
                    alt={item.alt}
                    width={900}
                    height={563}
                    loading="lazy"
                    decoding="async"
                    className="aspect-[16/10] w-full rounded-2xl border border-[#BFDBFE] object-cover shadow-xs"
                  />
                </div>
                <div className={reverse ? 'md:order-1 md:col-span-6' : 'md:col-span-6'}>
                  <p className="font-mono text-xs font-medium text-[#1A5BFA]">{item.era}</p>
                  <h2 className="mt-1.5 text-2xl font-bold text-[#0B1F52] sm:text-3xl">
                    {item.title}
                  </h2>
                  <p className="mt-4 max-w-[62ch] text-sm leading-relaxed text-[#334E88] sm:text-base">
                    {item.body}
                  </p>
                </div>
              </article>
            )
          })}
        </div>
      </section>
    </div>
  )
}
