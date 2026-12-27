import { Bell, User, Building2, FileText, Check } from 'lucide-react';
import './AuthShowcaseCluster.css';

export default function AuthShowcaseCluster() {
  return (
    <div className="jn-showcase-stage" aria-label="JobNest profile, job picks, hiring companies, and application status overview">
      <div className="jn-showcase-3d">
        {/* Animated Orange Dashed Curved Arrows */}
        <svg className="jn-showcase-arrows" viewBox="0 0 540 420" fill="none" aria-hidden="true">
          {/* Top-right: Fresh matches, just for you -> Jobs picked for you */}
          <path
            d="M 310 38 Q 282 44 278 62"
            className="jn-orange-dash-path jn-dash-1"
          />
          <path d="M 272 56 L 278 64 L 285 57" className="jn-orange-arrow-head" />

          {/* Top-left: Get noticed by recruiters -> Your JobNest profile */}
          <path
            d="M 156 76 Q 174 86 174 108"
            className="jn-orange-dash-path jn-dash-2"
          />
          <path d="M 168 102 L 174 110 L 180 102" className="jn-orange-arrow-head" />

          {/* Middle-left: Explore top employers -> Companies hiring */}
          <path
            d="M 224 252 Q 256 254 278 242"
            className="jn-orange-dash-path jn-dash-3"
          />
          <path d="M 271 239 L 280 241 L 276 249" className="jn-orange-arrow-head" />

          {/* Bottom-right: Follow every application -> Application status */}
          <path
            d="M 392 382 Q 356 392 324 374"
            className="jn-orange-dash-path jn-dash-4"
          />
          <path d="M 329 369 L 322 373 L 326 381" className="jn-orange-arrow-head" />
        </svg>

        {/* Floating Callout Labels */}
        <span className="jn-callout jn-callout-1">Fresh matches,<br />just for you</span>
        <span className="jn-callout jn-callout-2">Get noticed by<br />recruiters</span>
        <span className="jn-callout jn-callout-3">Explore top<br />employers</span>
        <span className="jn-callout jn-callout-4">Follow every<br />application</span>

        {/* Card 1: Jobs picked for you */}
        <div className="jn-sc-card jn-sc-card-jobs">
          <div className="jn-sc-card-head">
            <Bell size={14} className="jn-sc-icon-teal" />
            <span>Jobs picked for you</span>
          </div>
          <div className="jn-sc-inner-box">
            <div className="jn-sc-badge-peach">Lu</div>
            <div className="jn-sc-lines">
              <div className="jn-sc-line jn-sc-line-lg" />
              <div className="jn-sc-line jn-sc-line-sm" />
            </div>
          </div>
        </div>

        {/* Card 2: Your JobNest profile */}
        <div className="jn-sc-card jn-sc-card-profile">
          <div className="jn-sc-card-head">
            <User size={14} className="jn-sc-icon-teal" />
            <span>Your JobNest profile</span>
          </div>
          <div className="jn-sc-inner-box">
            <div className="jn-sc-avatar-mint">AK</div>
            <div className="jn-sc-lines">
              <div className="jn-sc-line jn-sc-line-lg" />
              <div className="jn-sc-line jn-sc-line-sm" />
            </div>
            <span className="jn-sc-pct">100%</span>
          </div>
        </div>

        {/* Card 3: Companies hiring */}
        <div className="jn-sc-card jn-sc-card-companies">
          <div className="jn-sc-card-head">
            <Building2 size={14} className="jn-sc-icon-teal" />
            <span>Companies hiring</span>
          </div>
          <div className="jn-sc-company-row">
            <span className="jn-sc-co jn-sc-co-navy">Lu</span>
            <span className="jn-sc-co jn-sc-co-orange">Ko</span>
            <span className="jn-sc-co jn-sc-co-teal">Or</span>
            <span className="jn-sc-co jn-sc-co-gray">+9</span>
          </div>
        </div>

        {/* Card 4: Application status */}
        <div className="jn-sc-card jn-sc-card-status">
          <div className="jn-sc-card-head">
            <FileText size={14} className="jn-sc-icon-teal" />
            <span>Application status</span>
          </div>
          <div className="jn-sc-status-grid">
            <div className="jn-sc-status-col">
              <span className="jn-sc-pill jn-sc-pill-blue">
                <Check size={11} /> Applied
              </span>
              <div className="jn-sc-line jn-sc-line-md" />
              <div className="jn-sc-line jn-sc-line-sm" />
            </div>
            <div className="jn-sc-status-col">
              <span className="jn-sc-pill jn-sc-pill-mint">
                Recruiter viewed
              </span>
              <div className="jn-sc-line jn-sc-line-md" />
              <div className="jn-sc-line jn-sc-line-sm" />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
