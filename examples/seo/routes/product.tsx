import { Page, Seo, route, type PageFetchContext } from "yvee";
import { publicOrigin, underBase } from "../client-config";

type Product = { slug: string; name: string; description: string; image: string };
const products: Record<string, Product> = {
  "seed-kit": {
    slug: "seed-kit",
    name: "Starter Seed Kit",
    description: "A small collection of easy-to-grow seeds for a first garden.",
    image: "/assets/seed-saving.svg",
  },
};

export class ProductPage extends Page<{ product?: Product }> {
  override fetch({ params }: PageFetchContext<{ product?: Product }>) {
    const product = params.slug ? products[params.slug] : undefined;
    if (!product) throw new Response("Product not found", { status: 404 });
    return { product };
  }

  override head() {
    const product = this.data.product;
    if (!product) return;
    return <Seo
      title={`${product.name} · Field Notes`}
      description={product.description}
      canonical={`${publicOrigin}${underBase(`/products/${encodeURIComponent(product.slug)}`)}`}
      image={`${publicOrigin}${underBase(product.image)}`}
      index={true}
    />;
  }

  override body() {
    const product = this.data.product;
    if (!product) return <main><h1>Product unavailable</h1></main>;
    return <main>
      <p>Product SEO example</p>
      <h1>{product.name}</h1>
      <p>{product.description}</p>
      <img src={underBase(product.image)} alt="Seed packets ready for planting" />
      <p><a href={underBase("/guides")}>Browse growing guides</a></p>
    </main>;
  }
}
route("/products/:slug")(ProductPage);
