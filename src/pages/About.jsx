import { Link } from 'react-router-dom'
import { ArrowRight } from '@phosphor-icons/react'
import { Card } from '../components/ui/primitives'
import { Button } from '../components/ui/button'

export default function About() {
  return (
    <div className="w-full">
      <section className="w-full bg-white py-8 text-[#334E88] sm:py-10">
        <div className="fluid-container">
          <h1 className="fluid-page-title bg-gradient-to-r from-[#0878F9] to-[#0754B8] bg-clip-text pb-0.5 font-extrabold text-transparent">
            About Us
          </h1>
          <p className="mt-1.5 max-w-[65ch] text-sm text-[#334E88] sm:text-base">
            St. Joseph&apos;s College (Autonomous), Tiruchirappalli, Tamil Nadu, India.
          </p>
        </div>
      </section>

      <section className="fluid-container fluid-section-y">
        <Card className="p-6 sm:p-8 lg:p-10">
          <div className="max-w-[65ch]">
            <h2 className="fluid-section-title font-bold text-[#0B1F52]">
              Content coming soon
            </h2>
            <p className="mt-3 text-sm leading-relaxed text-[#334E88] sm:text-base">
              This page is ready for your About Us content. Share the details you would like displayed here and we will update this section right away.
            </p>
            <div className="mt-6 flex flex-wrap gap-3">
              <Link to="/halls">
                <Button variant="primary" size="md">
                  Browse Venues
                  <ArrowRight size={16} weight="bold" />
                </Button>
              </Link>
              <Link to="/">
                <Button variant="secondary" size="md">
                  Back to Home
                </Button>
              </Link>
            </div>
          </div>
        </Card>
      </section>
    </div>
  )
}
