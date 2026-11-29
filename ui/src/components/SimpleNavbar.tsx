import { Link } from "react-router-dom";
import React from "react";

import Container from "@components/Container";
import Brand from "@/components/Brand";

interface Props { logoHref?: string; actionElement?: React.ReactNode }

export default function SimpleNavbar({ logoHref, actionElement }: Props) {
  return (
    <div>
      <Container>
        <div className="pb-4 my-4 border-b border-b-slate-200 isolate dark:border-b-slate-700">
          <div className="flex items-center justify-between">
            <Link to={logoHref ?? "/"} className="inline-flex">
              <Brand size={24} />
            </Link>
            <div>{actionElement}</div>
          </div>
        </div>
      </Container>
    </div>
  );
}
