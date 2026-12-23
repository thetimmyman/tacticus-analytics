# syntax=docker/dockerfile:1
# Supabase Auth v2.200.0 plus one patch, for a self-hosted stack that still has
# sessions from before v2.175.0.
#
# Auth v2.181.0 and later refuse the 22-character refresh tokens that releases
# before v2.175.0 issued, which signs those people out on their next refresh.
# legacy-refresh-tokens.patch accepts them again. A refresh replaces one with a
# current token, so the need for this image shrinks as people come back.
#
# Go back to the official image, and delete this directory and its workflow,
# once no live session holds a 22-character token:
#   select count(*) from auth.refresh_tokens t
#   join auth.sessions s on s.id = t.session_id
#   where not t.revoked and length(t.token) = 22;
#
# To move to a newer release, change the commit, the version and the runtime
# digest together, then run the upstream test suite with the patch applied.
FROM --platform=$BUILDPLATFORM golang:1.27.5-alpine3.24@sha256:73ccbb50bd7aee45389a12248d61e76f144a841429551fd6208201b535b09868 AS build
ARG TARGETOS TARGETARCH
ARG AUTH_VERSION=v2.200.0-ta.1
RUN apk add --no-cache git
WORKDIR /src
# The v2.200.0 release commit. Git checks the content against this hash.
ADD https://github.com/supabase/auth.git#2732acc2ae3ded09b71f5964decc631b8a2fe6bb .
RUN go mod download && go mod verify
COPY legacy-refresh-tokens.patch /tmp/
# git apply has no fuzz: if the source around the patch moved, the build stops.
RUN git apply --verbose /tmp/legacy-refresh-tokens.patch
RUN CGO_ENABLED=0 go vet ./internal/api ./internal/models \
  && CGO_ENABLED=0 go test -count=1 -run '^TestRefreshTokenGrantParams' ./internal/api
RUN CGO_ENABLED=0 GOOS=$TARGETOS GOARCH=$TARGETARCH go build -trimpath -buildvcs=false \
  -ldflags "-X github.com/supabase/auth/internal/utilities.Version=$AUTH_VERSION" \
  -o /out/auth .

# The official image with only its binary replaced, so its migrations, user and
# entrypoint stay exactly as released.
FROM public.ecr.aws/supabase/gotrue:v2.200.0@sha256:d802683e59043f37d2e08be01cdbdc496f0003d971b0baff6963060180cc601e
COPY --from=build --chown=root:root --chmod=0755 /out/auth /usr/local/bin/auth
