// CPU sky visibility and direct solar transmittance in the course's x/z plane.
// Input and output are planar float32 rasters. Compile with -O3 -fopenmp.
// Arguments: width height directions [x0 z0 x1 z1]. Cells outside the window stay 0.
#include <algorithm>
#include <cmath>
#include <cstdio>
#include <cstdlib>
#include <vector>

using Plane = std::vector<float>;
struct Step {
    int dx, dz;
    float distance;
};

static std::vector<Step> ray(float azimuth, bool solar) {
    std::vector<Step> steps;
    float dx = std::cos(azimuth), dz = std::sin(azimuth);
    for (float r = 1.f; r <= 384; r += solar ? std::max(.75f, r*.015f) : std::max(1.f, r*.09f)) {
        int i = std::lround(dx*r), j = std::lround(dz*r);
        if (!steps.empty() && i == steps.back().dx && j == steps.back().dz) continue;
        steps.push_back({i, j, std::hypot(float(i), float(j))});
    }
    return steps;
}

// Integral of cosine-weighted irradiance over visible elevations, normalised
// to the open hemisphere. tan(horizon elevation) is rise / run.
static float skyView(float slope) {
    return 1.f / (1.f + slope*slope);
}

int main(int argc, char **argv) {
    if (argc != 4 && argc != 8) return 1;
    const int w = std::atoi(argv[1]), h = std::atoi(argv[2]), directions = std::atoi(argv[3]);
    const int n = w*h;
    const bool part = argc == 8;
    const int x0 = part ? std::atoi(argv[4]) : 0, z0 = part ? std::atoi(argv[5]) : 0;
    const int x1 = part ? std::atoi(argv[6]) : w, z1 = part ? std::atoi(argv[7]) : h;
    if (x0 < 0 || z0 < 0 || x1 > w || z1 > h) return 1;
    Plane ground(n), canopy(n), solid(n), deck(n), sky(n), sun(n);
    auto input = std::fopen("scene.f32", "rb");
    for (auto plane : { &ground, &canopy, &solid, &deck })
        if (!input || std::fread(plane->data(), sizeof(float), n, input) != size_t(n)) return 2;
    std::fclose(input);

    const int samples = directions < 16 ? 1 : 9;
    for (int a=0; a < directions+samples; ++a) {
        const bool direct = a >= directions;
        // Afternoon sun from (-0.8, 0.6, 0.6), horizontal length 1.
        const float u = (a-directions+.5f)/samples - .5f;
        const float azimuth = direct ? std::atan2(.6f, -.8f) + .010f*u : (a+.37f)*6.2831853f/directions;
        const auto steps = ray(azimuth, direct);
        #pragma omp parallel for schedule(static)
        for (int z=z0; z<z1; ++z) {
            for (int x=x0; x<x1; ++x) {
                int p = x+w*z;
                if (ground[p] < 0.f) continue;
                float y = ground[p] + .18f;
                float opaque = 0.f, leaves = 0.f, upper = 0.f, lower = 1.e6f;
                float transmission = 1.f;
                for (auto s : steps) {
                    if (unsigned(x+s.dx) >= unsigned(w) || unsigned(z+s.dz) >= unsigned(h)) break;
                    int q = p+s.dx+w*s.dz;
                    float rise = ground[q]-y;
                    float top = rise + canopy[q];
                    if (direct) {
                        float light = .6f*s.distance;
                        float width = .20f + .005f*s.distance;
                        float obstruction = solid[q] ? top : rise;
                        float block = std::clamp(.5f+(obstruction-light)/(2*width),0.f,1.f);
                        if (deck[q] > 0) {
                            float dist = std::abs(y+light-(deck[q]-1.25f));
                            block = std::max(block, std::clamp(.5f+(1.25f-dist)/(2*width),0.f,1.f));
                        }
                        transmission = std::min(transmission, 1.f-block);
                        if (!solid[q] && top > light && light > rise + .24f*canopy[q])
                            transmission = std::min(transmission, .44f);
                        if (transmission < .001f) break;
                    } else {
                        float slope = (solid[q] ? top : rise)/s.distance;
                        opaque = std::max(opaque, slope);
                        leaves = std::max(leaves, top/s.distance);
                        if (deck[q] > 0) {
                            upper = std::max(upper, (deck[q]-y)/s.distance);
                            lower = std::min(lower, (deck[q]-2.5f-y)/s.distance);
                        }
                    }
                }
                if (direct) sun[p] += transmission / samples;
                else {
                    // Occlusion between deck soffit and deck top only.
                    auto open = [&](float horizon) {
                        float shadow = std::max(0.f,skyView(std::max(horizon,lower))-skyView(upper));
                        return skyView(horizon) - shadow;
                    };
                    sky[p] += (.58f*open(opaque)+.42f*open(leaves))/directions;
                }
            }
        }
        if ((a+1)%8 == 0) std::fprintf(stderr, "Horizon %d/%d\n",a+1,directions+samples);
    }
    auto output = std::fopen("light.f32", "wb");
    for (auto plane : { &sun, &sky })
        if (!output || std::fwrite(plane->data(), sizeof(float), n, output) != size_t(n)) return 3;
    return std::fclose(output);
}
