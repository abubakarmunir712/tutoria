import type { AnchorHTMLAttributes } from "react"
import { Link } from "react-router-dom"

/** A link that stays inside the single-page app for page paths and is a plain anchor otherwise. */
export function A({ href = "", children, ...rest }: AnchorHTMLAttributes<HTMLAnchorElement>) {
  const isPage = href.startsWith("/") && !href.includes("#")
  if (isPage) {
    return (
      <Link to={href.replace(/\/+$/, "") || "/"} {...rest}>
        {children}
      </Link>
    )
  }
  return (
    <a href={href} {...rest}>
      {children}
    </a>
  )
}
