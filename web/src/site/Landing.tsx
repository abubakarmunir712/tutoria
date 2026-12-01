import { A } from "./A"
import { SiteFooter, SiteHeader } from "./SiteChrome"
import "./site.css"

/** The public landing page. Plain content, so it renders before any script runs on the app. */
export function Landing() {
  return (
    <div className="site">
      <SiteHeader />
      <main>
<section className="hero"><div className="wrap">
  <div>
    <div className="kicker">Learning support, reimagined</div>
    <h1>Every child deserves a <span>personalised private tutor</span></h1>
    <p className="lead">Personalised learning, homework support and exam preparation, powered by AI and designed around your child's curriculum.</p>
    <div className="actions">
      <A className="btn btn-cta" href="/app/">Get Started &rarr;</A>
      <A className="btn btn-ghost" href="#features">Explore Tutoria</A>
    </div>
  </div>
  <div className="photo">
    <img src="/img/hero-child.webp" alt="A Ghanaian schoolchild learning with a tablet and headphones" width="1920" height="1280"/>
    <div className="float a">&#10024; Learn at their pace</div>
    <div className="float b">&#128214; Curriculum-aligned</div>
  </div>
</div></section>

<section className="sec" id="why"><div className="wrap split">
  <div>
    <div className="eyebrow">The challenge</div>
    <h2>Every child deserves help that keeps up.</h2>
    <p>School days move fast. When a difficult topic or an important exam comes up, parents need a trusted way to help their children keep learning at home.</p>
  </div>
  <div className="rows">
    <div className="row"><span className="num">01</span><div><h3>Homework can become a daily struggle.</h3><p>Questions do not always wait for the perfect moment, or for someone who already knows the answer.</p></div></div>
    <div className="row"><span className="num">02</span><div><h3>Some subjects need a little more time.</h3><p>Children learn differently, and one explanation at school may not be the one that clicks at home.</p></div></div>
    <div className="row"><span className="num">03</span><div><h3>Exams call for steady preparation.</h3><p>Revision is more useful when it is guided, focused and built around the learner's class and subject.</p></div></div>
    <div className="row"><span className="num">04</span><div><h3>Quality private tutoring is not always accessible.</h3><p>Tutoria puts personalised academic support within reach whenever your child needs it.</p></div></div>
  </div>
</div></section>

<section className="sec tint"><div className="wrap split">
  <div>
    <div className="eyebrow">Introducing Tutoria</div>
    <h2>A little more help, right when it matters.</h2>
    <p>Tutoria is an intelligent AI tutor that gives Ghanaian children personalised learning support at home, aligned with the curriculum they are already following.</p>
  </div>
  <ul className="ticks">
    <li>Accessible support for Primary 4 to SHS 3 learners.</li>
    <li>Explanations that adapt to the question, the topic and the child.</li>
    <li>A helpful companion for parents, without adding another complicated routine.</li>
  </ul>
</div></section>

<section className="sec" id="features"><div className="wrap">
  <div className="section-head">
    <div className="eyebrow">Ways to learn</div>
    <h2>Support that feels natural to use.</h2>
    <p>From a quick question to a full revision session, Tutoria meets learners in the moment and helps them move forward.</p>
  </div>
  <div className="cards">
    <div className="card"><div className="ico" style={{ background: "#e2f1fe" }}>💬</div><h3>Ask Tutoria</h3><p>Get clear, step-by-step help understanding questions and difficult topics. Past conversations are saved, so a lesson can be picked up again later.</p></div>
    <div className="card"><div className="ico" style={{ background: "#ffeacc" }}>🎙️</div><h3>Talk to Tutoria</h3><p>Talk it through out loud and hear the answer back, like real help. Voice works in English.</p></div>
    <div className="card"><div className="ico" style={{ background: "#ffe5ef" }}>📷</div><h3>Snap &amp; Solve</h3><p>Take a picture of a homework question and Tutoria walks through how to solve it.</p></div>
    <div className="card"><div className="ico" style={{ background: "#efe1ff" }}>📚</div><h3>Explore Subjects</h3><p>Browse subjects and topics built around Ghana's NaCCA curriculum for the learner's class.</p></div>
    <div className="card"><div className="ico" style={{ background: "#d4f7ee" }}>✅</div><h3>Quizzes and practice</h3><p>Short quizzes and quick checks for each unit. Tutoria gives a nudge on a wrong answer, then shows how to get there.</p></div>
    <div className="card"><div className="ico" style={{ background: "#fef5d2" }}>🏆</div><h3>XP, streaks and badges</h3><p>Learning earns points, daily streaks and badges, with a weekly class leaderboard that is off unless a parent or learner turns it on.</p></div>
  </div>
</div></section>

<section className="sec tint"><div className="wrap">
  <div className="section-head">
    <div className="eyebrow">Inside the app</div>
    <h2>Made to feel friendly for children.</h2>
  </div>
  <div className="shot-row">
    <figure className="shot"><img src="/img/student_home.webp" alt="The student home screen, with Ask Tutoria, Voice Tutor, Snap and Solve and Learn by Topic" loading="lazy"/><p>Home</p></figure>
    <figure className="shot"><img src="/img/chat_conversation.webp" alt="A conversation with the Mathematics tutor about fractions" loading="lazy"/><p>Ask the tutor</p></figure>
    <figure className="shot"><img src="/img/learn_tab.webp" alt="Subjects and topics to learn" loading="lazy"/><p>Learn by topic</p></figure>
    <figure className="shot"><img src="/img/rewards.webp" alt="The rewards screen showing level, streak and badges" loading="lazy"/><p>Rewards</p></figure>
  </div>
</div></section>

<section className="sec exam"><div className="wrap">
  <div className="session">
    <h3>Small steps. Stronger preparation.</h3>
    <span className="pill"><b>&#10022;</b> Revision session &middot; Ready</span>
  </div>
  <div>
    <div className="eyebrow">Exam preparation</div>
    <h2 style={{ fontSize: "clamp(30px,4.2vw,48px)", lineHeight: "1.05" }}>Prepare with purpose, from Primary 4 to SHS 3.</h2>
    <p style={{ margin: "20px 0 0", fontSize: "17px" }}>Tutoria helps learners turn revision into a consistent habit with support that is easy to return to whenever a test or exam is ahead.</p>
    <div className="pairs"><span>Revision support</span><span>Practice questions</span><span>Topic explanations</span><span>Study confidence</span></div>
  </div>
</div></section>

<section className="sec tint" id="how"><div className="wrap">
  <div className="section-head">
    <div className="eyebrow">How it works</div>
    <h2>Five simple steps to a better study session.</h2>
    <p>No complicated setup. Just a clear path from &ldquo;I don't get it&rdquo; to &ldquo;I can do this.&rdquo;</p>
  </div>
  <div className="steps">
    <div className="step"><span className="n">01</span><h3>Choose a class</h3><p>Start with the learner's current level.</p></div>
    <div className="step"><span className="n">02</span><h3>Select a subject</h3><p>Focus the session where it is needed.</p></div>
    <div className="step"><span className="n">03</span><h3>Ask a question</h3><p>Type it, say it or snap it.</p></div>
    <div className="step"><span className="n">04</span><h3>Learn interactively</h3><p>Follow an explanation that makes sense.</p></div>
    <div className="step"><span className="n">05</span><h3>Practise</h3><p>Build understanding through action.</p></div>
  </div>
</div></section>

<section className="sec">
  <div className="wrap">
    <div className="section-head">
      <div className="eyebrow">Subjects</div>
      <h2>Six subjects, one tutor.</h2>
    </div>
    <div className="chips">
      <span className="chip" style={{ background: "#dcebff", color: "#0057ff" }}>Mathematics</span>
      <span className="chip" style={{ background: "#ffe5ef", color: "#d12a5c" }}>English Language</span>
      <span className="chip" style={{ background: "#d4f7ee", color: "#0b8a63" }}>Science</span>
      <span className="chip" style={{ background: "#d3f3f6", color: "#0b7f8d" }}>Our World and Our People</span>
      <span className="chip" style={{ background: "#ffead7", color: "#c4590a" }}>Social Studies</span>
      <span className="chip" style={{ background: "#efe1ff", color: "#7036c2" }}>Computing</span>
    </div>
  </div>
</section>

<section className="sec tint" id="parents"><div className="wrap split">
  <div>
    <div className="eyebrow">For parents</div>
    <h2>More independence for them. More peace of mind for you.</h2>
    <p>Tutoria gives your child a place to start, try again and keep going, while giving you a clearer way to support their progress.</p>
    <div className="note" style={{ marginTop: "28px" }}>
      <h3>A helper, not a replacement</h3>
      <p>Tutoria uses AI, and AI can make mistakes. It is meant to support what children learn at school, not to replace teachers or parents.</p>
      <p>Read how we look after your family's information in our <A href="/privacy/">Privacy Policy</A> and <A href="/terms/">Terms and Conditions</A>.</p>
    </div>
  </div>
  <div className="rows">
    <div className="row"><span className="num">01</span><div><h3>Encourage independent learning</h3><p>Let children explore questions and build the habit of asking for help.</p></div></div>
    <div className="row"><span className="num">02</span><div><h3>Build confidence through practice</h3><p>Make difficult topics feel more approachable, one explanation at a time.</p></div></div>
    <div className="row"><span className="num">03</span><div><h3>Stay close to their progress</h3><p>See your child's streak and how well they know each topic, without needing to be the tutor for every subject.</p></div></div>
    <div className="row"><span className="num">04</span><div><h3>One account, more than one child</h3><p>Add each child with their own class and subjects, and switch between them. No unrelated advertising to children, and we do not sell personal information.</p></div></div>
  </div>
</div></section>

<section className="sec pricing" id="pricing"><div className="wrap">
  <div className="section-head">
    <div className="eyebrow">A helpful habit, within reach</div>
    <h2>Pay only for what your child uses.</h2>
    <p>Tutoria runs on credits. Start with a small pack, and top up when you need more. Pay with mobile money or card.</p>
  </div>
  <div className="pay"><span>Mobile money</span><span>Bank card</span></div>
</div></section>

<section className="download" id="get-the-app"><div className="wrap">
  <div className="eyebrow">Ready when they are</div>
  <h2>Give your child's education a boost.</h2>
  <p>Make their next question the start of something they understand. Use Tutoria in your browser today. The Android and iPhone apps are on their way.</p>
  <div className="stores">
    <A className="store" href="/app/"><svg className="sicon" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9.5" fill="none" stroke="#0057ff" strokeWidth="1.8"/><path d="M2.5 12h19M12 2.5c2.8 3 2.8 16 0 19M12 2.5c-2.8 3-2.8 16 0 19" fill="none" stroke="#0057ff" strokeWidth="1.8"/></svg><span><small>Use it in your</small><b>Web browser</b><em>Open now</em></span></A>
    <div className="store"><svg className="sicon" viewBox="0 0 24 24" aria-hidden="true"><path fill="#00d7fe" d="M3.6 1.6 13.4 12 3.6 22.4a1.9 1.9 0 0 1-.6-1.4V3a1.9 1.9 0 0 1 .6-1.4z"/><path fill="#ffce00" d="M17.2 8.2 13.4 12l3.8 3.8 4.3-2.4a1.9 1.9 0 0 0 0-3.4z"/><path fill="#00f076" d="M3.6 1.6a1.9 1.9 0 0 1 2-.1L17.2 8.2 13.4 12z"/><path fill="#ff3a44" d="M13.4 12l3.8 3.8L5.6 22.5a1.9 1.9 0 0 1-2-.1z"/></svg><span><small>Get it on</small><b>Google Play</b><em>Coming soon</em></span></div>
    <div className="store"><svg className="sicon" viewBox="0 0 24 24" aria-hidden="true"><path fill="#101a43" d="M12.152 6.896c-.948 0-2.415-1.078-3.96-1.04-2.04.027-3.91 1.183-4.961 3.014-2.117 3.675-.546 9.103 1.519 12.09 1.013 1.454 2.208 3.09 3.792 3.039 1.52-.065 2.09-.987 3.935-.987 1.831 0 2.35.987 3.96.948 1.637-.026 2.676-1.48 3.676-2.948 1.156-1.688 1.636-3.325 1.662-3.415-.039-.013-3.182-1.221-3.22-4.857-.026-3.04 2.48-4.494 2.597-4.559-1.429-2.09-3.623-2.324-4.39-2.376-2-.156-3.675 1.09-4.61 1.09zM15.53 3.83c.843-1.012 1.4-2.427 1.245-3.83-1.207.052-2.662.805-3.532 1.818-.78.896-1.454 2.338-1.273 3.714 1.338.104 2.715-.688 3.559-1.701"/></svg><span><small>Download on the</small><b>App Store</b><em>Coming soon</em></span></div>
  </div>
</div></section>
</main>
      <SiteFooter />
    </div>
  )
}
